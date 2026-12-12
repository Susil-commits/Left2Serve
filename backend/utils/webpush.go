package utils

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math/big"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/hkdf"
	"left2serve/backend/config"
)

type PushSubscription struct {
	Endpoint string `json:"endpoint"`
	Keys     struct {
		P256dh string `json:"p256dh"`
		Auth   string `json:"auth"`
	} `json:"keys"`
}

type pushJob struct {
	userID  int
	sub     PushSubscription
	payload []byte
}

type PushDispatcher struct {
	cfg        *config.Config
	httpClient *http.Client
	queue      chan pushJob
	ctx        context.Context
	cancel     context.CancelFunc
	wg         sync.WaitGroup
	closed     bool
	mu         sync.Mutex
	onGone     func(userID int, endpoint string)
}

var GlobalPushDispatcher *PushDispatcher

// InitPushDispatcher starts a bounded async worker pool for RFC 8291/8292 Web Push delivery.
func InitPushDispatcher(cfg *config.Config, onGone func(userID int, endpoint string)) *PushDispatcher {
	ctx, cancel := context.WithCancel(context.Background())
	d := &PushDispatcher{
		cfg:        cfg,
		httpClient: &http.Client{Timeout: 10 * time.Second},
		queue:      make(chan pushJob, 500),
		ctx:        ctx,
		cancel:     cancel,
		onGone:     onGone,
	}

	for i := 0; i < 3; i++ {
		d.wg.Add(1)
		go d.worker()
	}

	GlobalPushDispatcher = d
	return d
}

func StopPushDispatcher() {
	if GlobalPushDispatcher == nil {
		return
	}
	GlobalPushDispatcher.mu.Lock()
	if GlobalPushDispatcher.closed {
		GlobalPushDispatcher.mu.Unlock()
		return
	}
	GlobalPushDispatcher.closed = true
	GlobalPushDispatcher.mu.Unlock()

	GlobalPushDispatcher.cancel()
	close(GlobalPushDispatcher.queue)
	GlobalPushDispatcher.wg.Wait()
}

func (d *PushDispatcher) IsConfigured() bool {
	return d != nil && d.cfg != nil && d.cfg.VAPIDPublicKey != "" && d.cfg.VAPIDPrivateKey != ""
}

func (d *PushDispatcher) Enqueue(userID int, sub PushSubscription, payload any) {
	if !d.IsConfigured() || !strings.HasPrefix(sub.Endpoint, "https://") || sub.Keys.P256dh == "" || sub.Keys.Auth == "" {
		return
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return
	}

	d.mu.Lock()
	if d.closed {
		d.mu.Unlock()
		return
	}
	select {
	case d.queue <- pushJob{userID: userID, sub: sub, payload: raw}:
		d.mu.Unlock()
	default:
		d.mu.Unlock()
	}
}

func (d *PushDispatcher) worker() {
	defer d.wg.Done()
	for job := range d.queue {
		statusCode, err := SendWebPush(d.ctx, d.httpClient, job.sub, job.payload, d.cfg.VAPIDPublicKey, d.cfg.VAPIDPrivateKey, d.cfg.VAPIDSubject)
		if err != nil {
			log.Printf("WebPush delivery error for user %d: %v\n", job.userID, err)
			continue
		}
		if (statusCode == http.StatusNotFound || statusCode == http.StatusGone) && d.onGone != nil {
			d.onGone(job.userID, job.sub.Endpoint)
		}
	}
}

func decodeBase64URL(s string) ([]byte, error) {
	s = strings.TrimRight(s, "=")
	return base64.RawURLEncoding.DecodeString(s)
}

// EncryptWebPushPayload encrypts a Web Push message using RFC 8291 (aes128gcm).
func EncryptWebPushPayload(p256dhB64, authB64 string, plaintext []byte) ([]byte, error) {
	uaPubBytes, err := decodeBase64URL(p256dhB64)
	if err != nil {
		return nil, fmt.Errorf("invalid p256dh key: %w", err)
	}
	authSecret, err := decodeBase64URL(authB64)
	if err != nil {
		return nil, fmt.Errorf("invalid auth secret: %w", err)
	}

	curve := ecdh.P256()
	uaPub, err := curve.NewPublicKey(uaPubBytes)
	if err != nil {
		return nil, fmt.Errorf("invalid P-256 public key: %w", err)
	}

	asPriv, err := curve.GenerateKey(rand.Reader)
	if err != nil {
		return nil, err
	}
	asPubBytes := asPriv.PublicKey().Bytes()

	sharedSecret, err := asPriv.ECDH(uaPub)
	if err != nil {
		return nil, err
	}

	prkKey := hkdf.Extract(sha256.New, sharedSecret, authSecret)
	keyInfo := make([]byte, 0, 14+len(uaPubBytes)+len(asPubBytes))
	keyInfo = append(keyInfo, []byte("WebPush: info\x00")...)
	keyInfo = append(keyInfo, uaPubBytes...)
	keyInfo = append(keyInfo, asPubBytes...)

	ikm := make([]byte, 32)
	if _, err := io.ReadFull(hkdf.Expand(sha256.New, prkKey, keyInfo), ikm); err != nil {
		return nil, err
	}

	salt := make([]byte, 16)
	if _, err := io.ReadFull(rand.Reader, salt); err != nil {
		return nil, err
	}

	prk := hkdf.Extract(sha256.New, ikm, salt)
	cek := make([]byte, 16)
	if _, err := io.ReadFull(hkdf.Expand(sha256.New, prk, []byte("Content-Encoding: aes128gcm\x00")), cek); err != nil {
		return nil, err
	}
	nonce := make([]byte, 12)
	if _, err := io.ReadFull(hkdf.Expand(sha256.New, prk, []byte("Content-Encoding: nonce\x00")), nonce); err != nil {
		return nil, err
	}

	block, err := aes.NewCipher(cek)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}

	record := make([]byte, len(plaintext)+1)
	copy(record, plaintext)
	record[len(plaintext)] = 0x02 // RFC 8188 final record delimiter

	ciphertext := gcm.Seal(nil, nonce, record, nil)

	// Header: salt (16) || rs (4) || idlen (1) || keyid (65)
	out := make([]byte, 0, 21+len(asPubBytes)+len(ciphertext))
	out = append(out, salt...)
	var rsBuf [4]byte
	binary.BigEndian.PutUint32(rsBuf[:], 4096)
	out = append(out, rsBuf[:]...)
	out = append(out, byte(len(asPubBytes)))
	out = append(out, asPubBytes...)
	out = append(out, ciphertext...)
	return out, nil
}

// BuildVAPIDHeader builds an RFC 8292 Authorization header signed with ES256.
func BuildVAPIDHeader(endpoint, vapidPubB64, vapidPrivB64, subject string) (string, error) {
	u, err := url.Parse(endpoint)
	if err != nil {
		return "", err
	}
	aud := fmt.Sprintf("%s://%s", u.Scheme, u.Host)

	privBytes, err := decodeBase64URL(vapidPrivB64)
	if err != nil || len(privBytes) != 32 {
		return "", fmt.Errorf("invalid VAPID private key")
	}

	ecdhPriv, err := ecdh.P256().NewPrivateKey(privBytes)
	if err != nil {
		return "", err
	}
	pubBytes := ecdhPriv.PublicKey().Bytes()

	ecdsaPriv := &ecdsa.PrivateKey{
		PublicKey: ecdsa.PublicKey{
			Curve: elliptic.P256(),
			X:     new(big.Int).SetBytes(pubBytes[1:33]),
			Y:     new(big.Int).SetBytes(pubBytes[33:65]),
		},
		D: new(big.Int).SetBytes(privBytes),
	}

	headerJSON := `{"typ":"JWT","alg":"ES256"}`
	claimsJSON, _ := json.Marshal(map[string]any{
		"aud": aud,
		"exp": time.Now().Add(12 * time.Hour).Unix(),
		"sub": subject,
	})

	unsigned := base64.RawURLEncoding.EncodeToString([]byte(headerJSON)) + "." + base64.RawURLEncoding.EncodeToString(claimsJSON)
	digest := sha256.Sum256([]byte(unsigned))

	r, s, err := ecdsa.Sign(rand.Reader, ecdsaPriv, digest[:])
	if err != nil {
		return "", err
	}

	sig := make([]byte, 64)
	rBytes := r.Bytes()
	sBytes := s.Bytes()
	copy(sig[32-len(rBytes):32], rBytes)
	copy(sig[64-len(sBytes):64], sBytes)

	jwtStr := unsigned + "." + base64.RawURLEncoding.EncodeToString(sig)
	return fmt.Sprintf("vapid t=%s, k=%s", jwtStr, strings.TrimRight(vapidPubB64, "=")), nil
}

func SendWebPush(ctx context.Context, client *http.Client, sub PushSubscription, payload []byte, vapidPub, vapidPriv, subject string) (int, error) {
	body, err := EncryptWebPushPayload(sub.Keys.P256dh, sub.Keys.Auth, payload)
	if err != nil {
		return 0, err
	}

	authHeader, err := BuildVAPIDHeader(sub.Endpoint, vapidPub, vapidPriv, subject)
	if err != nil {
		return 0, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, sub.Endpoint, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Encoding", "aes128gcm")
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("TTL", "3600")
	req.Header.Set("Authorization", authHeader)

	resp, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)

	return resp.StatusCode, nil
}
