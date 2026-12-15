package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port                string
	ClientURL           string
	DatabaseURL         string
	ReadDatabaseURL     string
	DBHost              string
	DBPort              int
	DBUser              string
	DBPassword          string
	DBName              string
	DBSSL               bool
	JWTSecret           string
	MetricsToken        string
	AdminCode           string
	AdminEmail          string
	CloudinaryCloudName string
	CloudinaryAPIKey    string
	CloudinaryAPISecret string
	GeminiAPIKey        string
	RazorpayKeyID         string
	RazorpayKeySecret     string
	RazorpayWebhookSecret string
	SendGridAPIKey      string
	SMTPHost            string
	SMTPPort            int
	SMTPUser            string
	SMTPPass            string
	SMTPFrom            string
	RedisURL            string
	VAPIDPublicKey      string
	VAPIDPrivateKey     string
	VAPIDSubject        string
	TrustedProxies      []string
	IsProduction        bool
}

var AppConfig *Config

func LoadConfig() (*Config, error) {
	// Try loading .env if it exists
	_ = godotenv.Load(".env")

	port := getEnv("PORT", "5000")
	clientURL := getEnv("CLIENT_URL", "http://localhost:5173")
	databaseURL := os.Getenv("DATABASE_URL")
	readDatabaseURL := os.Getenv("READ_DATABASE_URL")
	dbHost := os.Getenv("DB_HOST")
	dbPort, _ := strconv.Atoi(getEnv("DB_PORT", "5432"))
	dbUser := os.Getenv("DB_USER")
	dbPassword := os.Getenv("DB_PASSWORD")
	dbName := os.Getenv("DB_NAME")
	dbSSL := os.Getenv("DB_SSL") == "1" || os.Getenv("DB_SSL") == "true"

	jwtSecret := os.Getenv("JWT_SECRET")
	if len(jwtSecret) < 16 {
		if jwtSecret == "" {
			return nil, fmt.Errorf("FATAL: JWT_SECRET environment variable is missing")
		}
		return nil, fmt.Errorf("FATAL: JWT_SECRET must be at least 16 characters long")
	}

	smtpPort, _ := strconv.Atoi(getEnv("SMTP_PORT", "587"))

	cfg := &Config{
		Port:                port,
		ClientURL:           clientURL,
		DatabaseURL:         databaseURL,
		ReadDatabaseURL:     readDatabaseURL,
		DBHost:              dbHost,
		DBPort:              dbPort,
		DBUser:              dbUser,
		DBPassword:          dbPassword,
		DBName:              dbName,
		DBSSL:               dbSSL,
		JWTSecret:           jwtSecret,
		MetricsToken:        os.Getenv("METRICS_TOKEN"),
		AdminCode:           os.Getenv("ADMIN_CODE"),
		AdminEmail:          os.Getenv("ADMIN_EMAIL"),
		CloudinaryCloudName: os.Getenv("CLOUDINARY_CLOUD_NAME"),
		CloudinaryAPIKey:    os.Getenv("CLOUDINARY_API_KEY"),
		CloudinaryAPISecret: os.Getenv("CLOUDINARY_API_SECRET"),
		GeminiAPIKey:        os.Getenv("GEMINI_API_KEY"),
		RazorpayKeyID:         os.Getenv("RAZORPAY_KEY_ID"),
		RazorpayKeySecret:     os.Getenv("RAZORPAY_KEY_SECRET"),
		RazorpayWebhookSecret: getEnv("RAZORPAY_WEBHOOK_SECRET", os.Getenv("RAZORPAY_KEY_SECRET")),
		SendGridAPIKey:      os.Getenv("SENDGRID_API_KEY"),
		SMTPHost:            getEnv("SMTP_HOST", "smtp.gmail.com"),
		SMTPPort:            smtpPort,
		SMTPUser:            os.Getenv("SMTP_USER"),
		SMTPPass:            os.Getenv("SMTP_PASS"),
		SMTPFrom:            getEnv("SMTP_FROM", os.Getenv("SMTP_USER")),
		RedisURL:            os.Getenv("REDIS_URL"),
		VAPIDPublicKey:      os.Getenv("VAPID_PUBLIC_KEY"),
		VAPIDPrivateKey:     os.Getenv("VAPID_PRIVATE_KEY"),
		VAPIDSubject:        getEnv("VAPID_SUBJECT", "mailto:support@left2serve.com"),
		TrustedProxies:      parseCSVList(getEnv("TRUSTED_PROXIES", "127.0.0.1/8,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16")),
		IsProduction:        os.Getenv("NODE_ENV") == "production" || os.Getenv("GO_ENV") == "production",
	}

	if cfg.SMTPFrom == "" {
		cfg.SMTPFrom = "Left2Serve <no-reply@left2serve.com>"
	}

	AppConfig = cfg
	return cfg, nil
}

func getEnv(key, defaultVal string) string {
	if val, ok := os.LookupEnv(key); ok && val != "" {
		return val
	}
	return defaultVal
}

func parseCSVList(val string) []string {
	parts := strings.Split(val, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
