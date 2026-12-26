package services

import (
	"testing"
	"time"

	"left2serve/backend/models"
)

func TestBuildPrefixTSQuery(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected string
	}{
		{"empty", "", ""},
		{"single word", "biryani", "biryani:*"},
		{"multiple words", "veg biryani", "veg:* & biryani:*"},
		{"special characters sanitized", "mac & cheese! (50%)", "mac:* & cheese:* & 50:*"},
		{"quotes and operators", "chef's | special!", "chefs:* & special:*"},
		{"only punctuation", "!!! &&& ---", ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := BuildPrefixTSQuery(tt.input)
			if got != tt.expected {
				t.Errorf("BuildPrefixTSQuery(%q) = %q, expected %q", tt.input, got, tt.expected)
			}
		})
	}
}

func TestListingCursorHelpers(t *testing.T) {
	now := time.UnixMilli(1700000000000).UTC()
	exp := time.UnixMilli(1700007200000).UTC()
	sample := models.FoodListing{
		ID:         42,
		Quantity:   25,
		CreatedAt:  now,
		ExpiryDate: exp,
	}

	if got := formatListingCursor("latest", sample); got != "1700000000000_42" {
		t.Errorf("latest cursor = %q, want 1700000000000_42", got)
	}
	if got := formatListingCursor("expiring", sample); got != "1700007200000_42" {
		t.Errorf("expiring cursor = %q, want 1700007200000_42", got)
	}
	if got := formatListingCursor("quantity", sample); got != "25_42" {
		t.Errorf("quantity cursor = %q, want 25_42", got)
	}

	qty, id, ok := parseQuantityCursor("25_42")
	if !ok || qty != 25 || id != 42 {
		t.Errorf("parseQuantityCursor(25_42) = (%d, %d, %v), want (25, 42, true)", qty, id, ok)
	}
	if _, _, ok := parseQuantityCursor("bad_cursor"); ok {
		t.Errorf("Expected invalid quantity cursor to fail parsing")
	}
}
