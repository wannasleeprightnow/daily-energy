package handler

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/isiyar/daily-energy/backend/internal/app/usecase"
	"github.com/isiyar/daily-energy/backend/internal/domain/models"
	"github.com/isiyar/daily-energy/backend/internal/domain/ports"
	"gorm.io/gorm"
)

type mutationActionRepo struct {
	ports.ActionRepository
	action            models.Action
	readErr, writeErr error
	updated, deleted  bool
}

func (r *mutationActionRepo) GetById(context.Context, string) (models.Action, error) {
	return r.action, r.readErr
}

func (r *mutationActionRepo) Update(_ context.Context, action models.Action) error {
	if r.writeErr != nil {
		return r.writeErr
	}
	r.updated, r.action = true, action
	return nil
}

func (r *mutationActionRepo) Delete(_ context.Context, id string, utgid int64) error {
	if r.writeErr != nil {
		return r.writeErr
	}
	if id != r.action.Id || utgid != r.action.Utgid {
		return errors.New("wrong mutation identity")
	}
	r.deleted = true
	return nil
}

func TestActionMutations(t *testing.T) {
	gin.SetMode(gin.TestMode)
	id := uuid.NewString()
	validBody := `{"date":123,"activity_name":"Рис","calories":200,"type":"Food","fat_grams":0}`
	for _, method := range []string{http.MethodPut, http.MethodDelete} {
		for _, tc := range []struct {
			name, identity, requestID, body string
			readErr, writeErr               error
			want                            int
		}{
			{name: "owner", identity: "42", requestID: id, body: validBody, want: http.StatusOK},
			{name: "no identity", requestID: id, body: validBody, want: http.StatusUnauthorized},
			{name: "wrong owner", identity: "43", requestID: id, body: validBody, want: http.StatusForbidden},
			{name: "invalid UUID", identity: "42", requestID: "bad", body: validBody, want: http.StatusBadRequest},
			{name: "not found", identity: "42", requestID: id, body: validBody, readErr: gorm.ErrRecordNotFound, want: http.StatusNotFound},
			{name: "read failure", identity: "42", requestID: id, body: validBody, readErr: errors.New("db unavailable"), want: http.StatusInternalServerError},
			{name: "write failure", identity: "42", requestID: id, body: validBody, writeErr: errors.New("db unavailable"), want: http.StatusInternalServerError},
			{name: "deleted concurrently", identity: "42", requestID: id, body: validBody, writeErr: gorm.ErrRecordNotFound, want: http.StatusNotFound},
		} {
			t.Run(method+"/"+tc.name, func(t *testing.T) {
				r := &mutationActionRepo{action: models.Action{Id: id, Utgid: 42, Type: models.Food}, readErr: tc.readErr, writeErr: tc.writeErr}
				h := NewActionHandler(usecase.NewActionUseCase(r), nil)
				w := httptest.NewRecorder()
				c, _ := gin.CreateTestContext(w)
				c.Request = httptest.NewRequest(method, "/actions/"+tc.requestID, strings.NewReader(tc.body))
				c.Request.Header.Set("Content-Type", "application/json")
				c.Params = gin.Params{{Key: "id", Value: tc.requestID}}
				if tc.identity != "" {
					c.Set("utgid", tc.identity)
				}
				if method == http.MethodPut {
					h.UpdateAction(c)
				} else {
					h.DeleteAction(c)
				}
				c.Writer.WriteHeaderNow()
				want := tc.want
				if method == http.MethodDelete && want == http.StatusOK {
					want = http.StatusNoContent
				}
				if w.Code != want {
					t.Fatalf("got %d %s, want %d", w.Code, w.Body, want)
				}
				if want >= 400 && (r.updated || r.deleted) {
					t.Fatal("unexpected mutation")
				}
				if tc.name == "owner" && method == http.MethodPut {
					if !r.updated || r.action.Id != id || r.action.Utgid != 42 || r.action.Calories != 200 || r.action.ProteinGrams != nil || r.action.FatGrams == nil || *r.action.FatGrams != 0 {
						t.Fatalf("incorrect saved action: %+v", r.action)
					}
				}
				if tc.name == "owner" && method == http.MethodDelete && !r.deleted {
					t.Fatal("not deleted")
				}
			})
		}
	}
}

func TestUpdateActionRejectsInvalidPayload(t *testing.T) {
	for _, body := range []string{
		`{"date":1,"activity_name":"Рис","calories":0,"type":"Food"}`,
		`{"date":1,"activity_name":"Рис","calories":200,"type":"Food","fat_grams":-1}`,
		`{"date":1,"activity_name":"Рис","calories":200,"type":"Activity"}`,
	} {
		id := uuid.NewString()
		r := &mutationActionRepo{action: models.Action{Id: id, Utgid: 42, Type: models.Food}}
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodPut, "/actions/"+id, strings.NewReader(body))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Params = gin.Params{{Key: "id", Value: id}}
		c.Set("utgid", "42")
		NewActionHandler(usecase.NewActionUseCase(r), nil).UpdateAction(c)
		if w.Code != http.StatusUnprocessableEntity || r.updated {
			t.Fatalf("got %d for %s", w.Code, body)
		}
	}
}
