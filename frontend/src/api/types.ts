/**
 * Types transcribed from `backend/api/openapi/openapi.yml`.
 * The OpenAPI file is the source of truth; update these if it changes.
 */

export type Gender = "Male" | "Female";
export type Goal = "LoseWeight" | "Maintain" | "GainMuscleMass";
export type PhysicalActivity = "Low" | "Medium" | "High";
export type ActionType = "Food" | "Activity";

export interface UserResponse {
  utgid: number;
  gender: Gender;
  date_of_birth: number;
  weight: number;
  height: number;
  goal: Goal;
  physical_activity: PhysicalActivity;
  name: string;
  macro_goals?: MacroGoals;
}

export type UserCreate = Omit<UserResponse, "macro_goals">;

export interface UserRequest {
  name: string;
  gender: Gender;
  date_of_birth: number;
  weight: number;
  height: number;
  goal: Goal;
  physical_activity: PhysicalActivity;
  macro_goals?: MacroGoals;
}

export type MacroKey = "protein_grams" | "fat_grams" | "carb_grams";
export type MacroGoals = Partial<Record<MacroKey, number>>;
export type MealMeasurements = MacroGoals & { weight_grams?: number };

export interface UserWeightHistoryResponse {
  utgid: number;
  date: number;
  weight: number;
  height: number;
}

export interface UserWeightHistoryRequest {
  date: number;
  weight: number;
  height: number;
}

export interface PlanResponse {
  id: string;
  utgid: number;
  date: number;
  calories_to_consume: number;
  calories_to_burn: number;
  recommendation: string;
  type: ActionType;
}

export interface PlanRequest {
	timezone: string;
}

export interface ActionResponse extends MealMeasurements {
  id: string;
  utgid: number;
  date: number;
  activity_name: string;
  calories: number;
  type: ActionType;
}

export interface ActionRequest extends MealMeasurements {
  date: number;
  activity_name: string;
  calories: number;
  type: ActionType;
}

export interface CaloriesRequest {
  title: string;
}

export interface ActivityCaloriesRequest {
  title: string;
  weight: number;
  height: number;
  gender: Gender;
  date_of_birth: number;
  physical_activity: PhysicalActivity;
  duration_minutes: number;
}

export interface CaloriesResponse {
  calories: number | null;
}

export interface MealEstimate {
  title: string;
  weight_grams: number | null;
  weight_source: "scale" | "estimated" | "manual" | "unreadable";
  per_100g: Record<MacroKey | "calories", number>;
}

export interface ErrorResponse {
  error: string;
  details?: string;
}

/** Payload collected during onboarding (POST /api/users). */
export type OnboardingProfile = Omit<UserCreate, "utgid">;
