package services

import "testing"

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
