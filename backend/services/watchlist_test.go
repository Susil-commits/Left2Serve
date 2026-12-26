package services

import "testing"

func TestValidateWatchlistCoords(t *testing.T) {
	if err := validateWatchlistCoords(12.9716, 77.5946); err != nil {
		t.Errorf("Expected valid coords to pass, got %v", err)
	}
	if err := validateWatchlistCoords(95, 77.5946); err == nil {
		t.Errorf("Expected out-of-range latitude to fail")
	}
	if err := validateWatchlistCoords(12.9716, -181); err == nil {
		t.Errorf("Expected out-of-range longitude to fail")
	}
}
