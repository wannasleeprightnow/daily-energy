package handler

import (
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/isiyar/daily-energy/backend/internal/app/usecase"
	"github.com/isiyar/daily-energy/backend/internal/domain/models"
	"github.com/isiyar/daily-energy/backend/internal/interfaces/http/dto"
	"github.com/isiyar/daily-energy/backend/pkg/utils"
	"github.com/isiyar/daily-energy/backend/pkg/validator"
	"gorm.io/gorm"
)

type ActionHandler struct {
	actionUC *usecase.ActionUseCase
	userUC   *usecase.UserUseCase
}

func NewActionHandler(actionUC *usecase.ActionUseCase, userUC *usecase.UserUseCase) *ActionHandler {
	return &ActionHandler{
		actionUC: actionUC,
		userUC:   userUC,
	}
}

func (h *ActionHandler) CreateAction(c *gin.Context) {
	utgid, ok := authenticatedUserID(c)
	if !ok {
		return
	}

	if _, err := h.userUC.Execute(c.Request.Context(), utgid); errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	var req dto.ActionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request", "details": err.Error()})
		return
	}

	if err := validator.Struct(req); err != nil {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "validation failed", "details": err.Error()})
		return
	}
	if req.Type != models.Food && req.HasMealNutrition() {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "validation failed: nutrition fields are for meals only"})
		return
	}

	domainAction := req.ToAction(utgid)
	if err := h.actionUC.Add(c.Request.Context(), &domainAction); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, dto.ToActionResponse(domainAction))
}

func (h *ActionHandler) GetAction(c *gin.Context) {
	utgid, ok := userIDFromContext(c)
	if !ok {
		return
	}

	id := c.Param("id")
	action, err := h.actionUC.Execute(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	if action.Utgid != utgid {
		log.Printf("Utgid mismatch: Action.Utgid=%d, Context=%d", action.Utgid, utgid)
		c.JSON(http.StatusForbidden, gin.H{"error": "utgid mismatch"})
		return
	}

	c.JSON(http.StatusOK, dto.ToActionResponse(action))
}

func (h *ActionHandler) GetActions(c *gin.Context) {
	utgid, ok := authenticatedUserID(c)
	if !ok {
		return
	}

	if _, err := h.userUC.Execute(c.Request.Context(), utgid); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	startInt, finishInt, err := utils.ParseStartFinish(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err})
		return
	}

	if startInt > finishInt {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "start must be less than end"})
		return
	}

	t := c.Query("type")

	actions, err := h.actionUC.GetByStartTimeAndFinishTimeAndType(c.Request.Context(), startInt, finishInt, utgid, t)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, dto.ToActionsResponse(actions))
}

func (h *ActionHandler) ownedAction(c *gin.Context) (models.Action, bool) {
	utgid, ok := userIDFromContext(c)
	if !ok {
		return models.Action{}, false
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid action id"})
		return models.Action{}, false
	}
	action, err := h.actionUC.Execute(c.Request.Context(), id.String())
	if err != nil {
		actionMutationError(c, err)
		return models.Action{}, false
	}
	if action.Utgid != utgid {
		c.JSON(http.StatusForbidden, gin.H{"error": "utgid mismatch"})
		return models.Action{}, false
	}
	return action, true
}

func actionMutationError(c *gin.Context, err error) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "action not found"})
		return
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to modify action"})
}

func (h *ActionHandler) UpdateAction(c *gin.Context) {
	action, ok := h.ownedAction(c)
	if !ok {
		return
	}
	var req dto.ActionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}
	if err := validator.Struct(req); err != nil {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "validation failed", "details": err.Error()})
		return
	}
	if req.Type != action.Type || (req.Type != models.Food && req.HasMealNutrition()) {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "validation failed: cannot change action type"})
		return
	}
	action.Date, action.ActivityName, action.Calories = req.Date, req.ActivityName, req.Calories
	action.MealNutrition = models.MealNutrition(req.MealNutritionFields)
	if err := h.actionUC.Update(c.Request.Context(), action); err != nil {
		actionMutationError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.ToActionResponse(action))
}

func (h *ActionHandler) DeleteAction(c *gin.Context) {
	action, ok := h.ownedAction(c)
	if !ok {
		return
	}
	if err := h.actionUC.Delete(c.Request.Context(), action.Id, action.Utgid); err != nil {
		actionMutationError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
