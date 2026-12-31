package repository

import (
	"context"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/isiyar/daily-energy/backend/internal/adapters/adapterModels"
	"github.com/isiyar/daily-energy/backend/internal/domain/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestMealStoragePostgres(t *testing.T) {
	dsn := os.Getenv("MEAL_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("set MEAL_TEST_POSTGRES_DSN to test with a PostgreSQL instance")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	tx := db.Begin()
	if tx.Error != nil {
		t.Fatal(tx.Error)
	}
	t.Cleanup(func() { tx.Rollback() })
	// Use a transaction-local schema to avoid touching other data.
	schema := `"meal_test_` + uuid.NewString() + `"`
	for _, query := range []string{
		`CREATE SCHEMA ` + schema,
		`SET LOCAL search_path TO ` + schema,
		`CREATE TABLE users (utgid bigint PRIMARY KEY, name text)`,
		`INSERT INTO users VALUES (42, 'Test')`,
		`CREATE TABLE actions (id uuid PRIMARY KEY, utgid bigint, date bigint, activity_name text, calories bigint, type text)`,
	} {
		if err := tx.Exec(query).Error; err != nil {
			t.Fatal(err)
		}
	}
	legacyID := uuid.NewString()
	if err := tx.Exec(`INSERT INTO actions VALUES (?, 42, 1, 'Old meal', 412, 'Food')`, legacyID).Error; err != nil {
		t.Fatal(err)
	}
	if err := tx.AutoMigrate(&adapterModels.User{}, &adapterModels.Action{}); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	users, actions := NewUserRepository(tx), NewActionRepository(tx)
	legacy, err := actions.GetById(ctx, legacyID)
	if err != nil || legacy.ProteinGrams != nil || legacy.WeightGrams != nil || legacy.Calories != 412 {
		t.Fatalf("legacy=%+v, error=%v", legacy, err)
	}
	protein := 120
	u := models.User{Utgid: 42, Name: "Test", MacroGoals: &models.MacroGoals{ProteinGrams: &protein}}
	if err := users.Save(ctx, u); err != nil {
		t.Fatal(err)
	}
	u.Name, u.MacroGoals = "Edited", nil
	returned, err := users.Update(ctx, 42, u)
	if err != nil || returned.Utgid != 42 || returned.Name != "Edited" || returned.MacroGoals.ProteinGrams == nil || *returned.MacroGoals.ProteinGrams != 120 {
		t.Fatalf("profile update did not preserve override: %+v, %v", returned, err)
	}
	u.MacroGoals = &models.MacroGoals{}
	returned, err = users.Update(ctx, 42, u)
	if err != nil || returned.Utgid != 42 || returned.MacroGoals.ProteinGrams != nil {
		t.Fatalf("profile update did not clear override: %+v, %v", returned, err)
	}
	weight, fat := 350.0, 0.0
	newID := uuid.NewString()
	if err := actions.Save(ctx, &models.Action{
		Id: newID, Utgid: 42, Date: 1, ActivityName: "New meal", Type: models.Food, Calories: 525,
		MealNutrition: models.MealNutrition{WeightGrams: &weight, FatGrams: &fat},
	}); err != nil {
		t.Fatal(err)
	}
	meal, err := actions.GetById(ctx, newID)
	if err != nil || meal.WeightGrams == nil || *meal.WeightGrams != 350 || meal.FatGrams == nil || *meal.FatGrams != 0 || meal.CarbGrams != nil {
		t.Fatalf("new meal=%+v, error=%v", meal, err)
	}
}
