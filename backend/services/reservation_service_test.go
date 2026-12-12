package services

import "testing"

func TestIsValidReservationTransition(t *testing.T) {
	tests := []struct {
		from     string
		to       string
		expected bool
	}{
		{"pending", "approved", true},
		{"pending", "collected", true},
		{"pending", "cancelled", true},
		{"approved", "collected", true},
		{"approved", "cancelled", true},
		{"approved", "approved", false},
		{"collected", "cancelled", false},
		{"collected", "approved", false},
		{"collected", "collected", false},
		{"cancelled", "approved", false},
		{"cancelled", "collected", false},
	}

	for _, tt := range tests {
		got := isValidReservationTransition(tt.from, tt.to)
		if got != tt.expected {
			t.Errorf("isValidReservationTransition(%q, %q) = %v, expected %v", tt.from, tt.to, got, tt.expected)
		}
	}
}
