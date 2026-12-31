package dto

import (
	"github.com/google/uuid"
	"github.com/isiyar/daily-energy/backend/internal/domain/models"
)

type ActionRequest struct {
	Date         int64             `json:"date" validate:"required"`
	ActivityName string            `json:"activity_name" validate:"required"`
	Calories     int               `json:"calories" validate:"required,min=1"`
	Type         models.ActionType `json:"type" validate:"required,oneof=Food Activity"`
	MealNutritionFields
}

type MealNutritionFields struct {
	WeightGrams  *float64 `json:"weight_grams,omitempty" validate:"omitempty,gt=0,lte=20000"`
	ProteinGrams *float64 `json:"protein_grams,omitempty" validate:"omitempty,gte=0,lte=20000"`
	FatGrams     *float64 `json:"fat_grams,omitempty" validate:"omitempty,gte=0,lte=20000"`
	CarbGrams    *float64 `json:"carb_grams,omitempty" validate:"omitempty,gte=0,lte=20000"`
}

func (a *ActionRequest) HasMealNutrition() bool {
	return a.WeightGrams != nil || a.ProteinGrams != nil || a.FatGrams != nil || a.CarbGrams != nil
}

func (a *ActionRequest) ToAction(utgid int64) models.Action {
	return models.Action{
		Id:            uuid.New().String(),
		Utgid:         utgid,
		Date:          a.Date,
		ActivityName:  a.ActivityName,
		Calories:      a.Calories,
		Type:          a.Type,
		MealNutrition: models.MealNutrition(a.MealNutritionFields),
	}
}
