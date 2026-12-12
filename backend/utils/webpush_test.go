package utils

import (
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"strings"
	"testing"
)

func TestEncryptWebPushPayloadAndVAPID(t *testing.T) {
	// Generate test receiver keypair
	uaKey, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("failed to generate UA key: %v", err)
	}
	p256dh := base64.RawURLEncoding.EncodeToString(uaKey.PublicKey().Bytes())

	authBytes := make([]byte, 16)
	_, _ = rand.Read(authBytes)
	auth := base64.RawURLEncoding.EncodeToString(authBytes)

	encrypted, err := EncryptWebPushPayload(p256dh, auth, []byte(`{"title":"Fresh Biryani"}`))
	if err != nil {
		t.Fatalf("EncryptWebPushPayload failed: %v", err)
	}
	// Minimum header length: 16 (salt) + 4 (rs) + 1 (idlen) + 65 (pub) = 86 bytes + ciphertext
	if len(encrypted) <= 86 {
		t.Errorf("Expected encrypted payload > 86 bytes, got %d", len(encrypted))
	}
	if encrypted[20] != 65 {
		t.Errorf("Expected 65-byte P-256 public key length in header, got %d", encrypted[20])
	}

	// Generate test VAPID keypair
	vapidPriv, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("failed to generate VAPID key: %v", err)
	}
	vapidPrivB64 := base64.RawURLEncoding.EncodeToString(vapidPriv.Bytes())
	vapidPubB64 := base64.RawURLEncoding.EncodeToString(vapidPriv.PublicKey().Bytes())

	header, err := BuildVAPIDHeader("https://fcm.googleapis.com/fcm/send/abc", vapidPubB64, vapidPrivB64, "mailto:support@left2serve.com")
	if err != nil {
		t.Fatalf("BuildVAPIDHeader failed: %v", err)
	}
	if !strings.HasPrefix(header, "vapid t=") || !strings.Contains(header, ", k=") {
		t.Errorf("Unexpected VAPID header format: %s", header)
	}
}
