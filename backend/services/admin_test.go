package services

import "testing"

func TestSanitizeCSVCell(t *testing.T) {
	tests := []struct {
		in   string
		want string
	}{
		{"", ""},
		{"Fresh Meals", "Fresh Meals"},
		{"=HYPERLINK(\"http://evil.test\",\"click\")", "'=HYPERLINK(\"http://evil.test\",\"click\")"},
		{"+12345", "'+12345"},
		{"-12345", "'-12345"},
		{"@SUM(1+1)", "'@SUM(1+1)"},
		{"\tcmd", "'\tcmd"},
		{"\rcmd", "'\rcmd"},
	}

	for _, tc := range tests {
		got := sanitizeCSVCell(tc.in)
		if got != tc.want {
			t.Errorf("sanitizeCSVCell(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}
