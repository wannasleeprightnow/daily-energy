package dto

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/isiyar/daily-energy/backend/pkg/validator"
)

func TestMealActionKeepsUnknownDistinctFromZero(t *testing.T) {
	for _, tc := range []struct{ fields, present string }{
		{"", ""},
		{`,"weight_grams":255,"fat_grams":0`, `"fat_grams":0`},
	} {
		var req ActionRequest
		if err := json.Unmarshal([]byte(`{"date":1,"activity_name":"Рис","calories":300,"type":"Food"`+tc.fields+`}`), &req); err != nil {
			t.Fatal(err)
		}
		if err := validator.Struct(req); err != nil {
			t.Fatal(err)
		}
		response, err := json.Marshal(ToActionResponse(req.ToAction(10)))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(response), `"protein_grams"`) || (tc.present == "" && strings.Contains(string(response), `"fat_grams"`)) || !strings.Contains(string(response), tc.present) {
			t.Fatalf("unexpected response %s", response)
		}
	}
}

func TestMacroGoalUpdateDistinguishesOmittedAndReset(t *testing.T) {
	for _, tc := range []struct {
		payload  string
		replaces bool
	}{
		{`{}`, false},
		{`{"macro_goals":{}}`, true},
		{`{"macro_goals":{"protein_grams":90}}`, true},
	} {
		var req UserRequest
		if err := json.Unmarshal([]byte(tc.payload), &req); err != nil {
			t.Fatal(err)
		}
		if got := req.ToUser().MacroGoals != nil; got != tc.replaces {
			t.Fatalf("macro override replacement = %v for %s", got, tc.payload)
		}
	}
}
