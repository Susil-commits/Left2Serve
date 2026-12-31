package middleware

import (
	"testing"

	"left2serve/backend/config"
)

func TestIsOriginAllowed(t *testing.T) {
	cfg := &config.Config{ClientURL: "https://app.left2serve.com,https://preview.left2serve.com"}

	allowed := []string{
		"",
		"http://localhost:3000",
		"http://localhost:3001",
		"https://app.left2serve.com",
		"https://preview.left2serve.com",
	}
	for _, origin := range allowed {
		if !IsOriginAllowed(origin, cfg) {
			t.Errorf("Expected origin %q to be allowed", origin)
		}
	}

	blocked := []string{
		"https://evil-phish.vercel.app",
		"https://left2serve.vercel.app",
		"https://attacker.example.com",
	}
	for _, origin := range blocked {
		if IsOriginAllowed(origin, cfg) {
			t.Errorf("Expected untrusted origin %q to be rejected", origin)
		}
	}
}
