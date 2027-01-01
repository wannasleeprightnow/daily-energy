package repository

import (
	"context"
	"github.com/google/uuid"
	"github.com/isiyar/daily-energy/backend/internal/adapters/adapterModels"
	"github.com/isiyar/daily-energy/backend/internal/domain/models"
	"github.com/isiyar/daily-energy/backend/internal/domain/ports"
	"gorm.io/gorm"
)

type actionRepository struct {
	db *gorm.DB
}

func NewActionRepository(db *gorm.DB) ports.ActionRepository {
	return &actionRepository{db: db}
}

func (r *actionRepository) GetById(ctx context.Context, id string) (models.Action, error) {
	aid, err := uuid.Parse(id)
	if err != nil {
		return models.Action{}, err
	}

	var a adapterModels.Action
	if err := r.db.WithContext(ctx).First(&a, "id = ?", aid).Error; err != nil {
		return models.Action{}, err
	}
	return toDomainAction(a), nil
}

func (r *actionRepository) GetByStartTimeAndFinishTime(ctx context.Context, startAt, finishAt, utgid int64) ([]models.Action, error) {
	var adapterActions []adapterModels.Action

	err := r.db.WithContext(ctx).
		Where("utgid = ? AND date BETWEEN ? AND ?", utgid, startAt, finishAt).
		Order("date DESC").
		Find(&adapterActions).Error

	if err != nil {
		return nil, err
	}

	return toDomainActions(adapterActions), nil
}

func (r *actionRepository) GetByStartTimeAndFinishTimeAndType(ctx context.Context, startAt, finishAt, utgid int64, actionType string) ([]models.Action, error) {
	var adapterActions []adapterModels.Action

	err := r.db.WithContext(ctx).
		Where("utgid = ? AND type = ? AND date BETWEEN ? AND ?", utgid, actionType, startAt, finishAt).
		Order("date DESC").
		Find(&adapterActions).Error

	if err != nil {
		return nil, err
	}

	return toDomainActions(adapterActions), nil
}

func (r *actionRepository) Save(ctx context.Context, action *models.Action) error {
	actionAdapter := toAdapterAction(*action)
	if err := r.db.WithContext(ctx).Save(&actionAdapter).Error; err != nil {
		return err
	}
	return nil
}

func (r *actionRepository) Update(ctx context.Context, action models.Action) error {
	id, err := uuid.Parse(action.Id)
	if err != nil {
		return err
	}
	// An update must not insert a missing record; maps also write known zeros
	// and clear unknown nutrition to NULL instead of skipping those values.
	result := r.db.WithContext(ctx).Model(&adapterModels.Action{}).
		Where("id = ? AND utgid = ?", id, action.Utgid).
		Updates(map[string]interface{}{
			"date": action.Date, "activity_name": action.ActivityName, "calories": action.Calories,
			"weight_grams": action.WeightGrams, "protein_grams": action.ProteinGrams,
			"fat_grams": action.FatGrams, "carb_grams": action.CarbGrams,
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *actionRepository) Delete(ctx context.Context, id string, utgid int64) error {
	aid, err := uuid.Parse(id)
	if err != nil {
		return err
	}
	result := r.db.WithContext(ctx).Where("id = ? AND utgid = ?", aid, utgid).Delete(&adapterModels.Action{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}
