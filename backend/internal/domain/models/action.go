package models

type ActionType string

const (
	Food     ActionType = "Food"
	Activity ActionType = "Activity"
)

type Action struct {
	Id           string
	Utgid        int64
	Date         int64
	ActivityName string
	Calories     int
	Type         ActionType
	MealNutrition
}

// Nil means unknown, not zero (including for entries made before meal analysis).
type MealNutrition struct {
	WeightGrams  *float64
	ProteinGrams *float64
	FatGrams     *float64
	CarbGrams    *float64
}
