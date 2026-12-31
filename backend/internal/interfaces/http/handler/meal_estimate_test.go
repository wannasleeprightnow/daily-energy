package handler

import (
	"bytes"
	"encoding/json"
	"image"
	"image/jpeg"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/isiyar/daily-energy/backend/config"
)

const sampleMeal = `{"title":"Рис с курицей","weight_grams":350,"weight_source":"scale","per_100g":{"calories":150,"protein_grams":18,"fat_grams":0,"carb_grams":19}}`

func TestMealPhotoEstimate(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct {
			Model    string `json:"model"`
			Messages []struct {
				Content json.RawMessage `json:"content"`
			} `json:"messages"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil || len(payload.Messages) != 2 || payload.Model != "vision-test" {
			t.Errorf("unexpected provider payload: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if !bytes.Contains(payload.Messages[1].Content, []byte("data:image/jpeg;base64,")) || !bytes.Contains(payload.Messages[1].Content, []byte("масло")) {
			t.Error("provider did not receive the image and description")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"choices": []any{
			map[string]any{"message": map[string]string{"content": sampleMeal}},
		}})
	}))
	defer upstream.Close()
	var imageData bytes.Buffer
	if err := jpeg.Encode(&imageData, image.NewRGBA(image.Rect(0, 0, 5, 5)), nil); err != nil {
		t.Fatal(err)
	}
	req := mealPhotoRequest(t, imageData.Bytes())
	res := serveMeal(req, config.Config{MealAIModel: "vision-test", APIPath: upstream.URL})
	if res.Code != http.StatusOK || res.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("got %d %s", res.Code, res.Body)
	}
	var result mealEstimate
	if err := json.Unmarshal(res.Body.Bytes(), &result); err != nil || result.WeightSource != "scale" || result.WeightGrams == nil || *result.WeightGrams != 350 || result.Per100g.FatGrams == nil || *result.Per100g.FatGrams != 0 {
		t.Fatalf("unexpected result %s (%v)", res.Body, err)
	}
}

func TestMealRejectsInvalidUploads(t *testing.T) {
	for _, tc := range []struct {
		data []byte
		code int
	}{
		{[]byte("not a photo"), http.StatusBadRequest},
		{make([]byte, maxMealPhoto+1), http.StatusRequestEntityTooLarge},
	} {
		if got := serveMeal(mealPhotoRequest(t, tc.data), config.Config{}); got.Code != tc.code {
			t.Fatalf("got %d %s, want %d", got.Code, got.Body, tc.code)
		}
	}
}

func TestParseMealEstimate(t *testing.T) {
	manual := 220.0
	photo := mealInput{Photo: []byte{1}}
	for _, tc := range []struct {
		name, payload, source string
		input                 mealInput
		wantWeight            *float64
		invalid               bool
	}{
		{"unreadable", strings.Replace(sampleMeal, `"scale"`, `"unreadable"`, 1), "unreadable", photo, nil, false},
		{"user override", sampleMeal, "manual", mealInput{WeightGrams: &manual}, &manual, false},
		{"invented scale", sampleMeal, "", mealInput{}, nil, true},
		{"missing fat", strings.Replace(sampleMeal, `"fat_grams":0,`, "", 1), "", photo, nil, true},
		{"no food", "null", "", photo, nil, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := parseMealEstimate(tc.payload, tc.input)
			if tc.invalid {
				if err == nil {
					t.Fatal("expected invalid estimate")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if tc.payload == "null" && got == nil {
				return
			}
			if got == nil || got.WeightSource != tc.source || (got.WeightGrams == nil) != (tc.wantWeight == nil) ||
				(tc.wantWeight != nil && *got.WeightGrams != *tc.wantWeight) {
				t.Fatalf("unexpected result: %+v", got)
			}
		})
	}
}

func mealPhotoRequest(t *testing.T, data []byte) *http.Request {
	t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("photo", "meal.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := form.WriteField("description", "масло"); err != nil {
		t.Fatal(err)
	}
	if err := form.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/meal", &body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	return req
}

func serveMeal(req *http.Request, cfg config.Config) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = req
	NewAiHandler(cfg).EstimateMeal(c)
	return w
}
