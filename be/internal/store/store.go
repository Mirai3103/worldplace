package store

import (
	"context"
	"time"
	"wplacebe/internal/database"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	q  *database.Queries
	db *pgxpool.Pool
}

func New(pool *pgxpool.Pool) *Store {
	return &Store{q: database.New(pool), db: pool}
}

func (s *Store) CreateUser(ctx context.Context, name string) (database.User, error) {
	return s.q.CreateUser(ctx, &name)
}
func (s *Store) GetUser(ctx context.Context, id string) (database.User, error) {
	var uuid pgtype.UUID
	err := uuid.Scan(id)
	if err != nil {
		return database.User{}, err
	}
	return s.q.GetUser(ctx, uuid)
}

func (s *Store) ListUsers(ctx context.Context, limit, offset int32) ([]database.User, error) {
	return s.q.ListUsers(ctx, database.ListUsersParams{
		Limit:  limit,
		Offset: offset,
	})
}

func (s *Store) GetPixelsInWindow(ctx context.Context, ixMin, ixMax, iyMin, iyMax int32) ([]database.PixelsCurrent, error) {
	return s.q.GetPixelsInWindow(ctx, database.GetPixelsInWindowParams{
		IxMin: ixMin,
		IxMax: ixMax,
		IyMin: iyMin,
		IyMax: iyMax,
	})
}

func (s *Store) PutPixelIntoIndex(ctx context.Context, ix, iy, colorRgb int32) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	err = qtx.RecordPixelByIndex(ctx, database.RecordPixelByIndexParams{
		Time:     pgtype.Timestamptz{Time: time.Now(), Valid: true},
		Ix:       ix,
		Iy:       iy,
		ColorRgb: colorRgb,
		UserID:   pgtype.UUID{Valid: false},
	})
	if err != nil {
		return err
	}

	err = qtx.PutPixelIntoIndex(ctx, database.PutPixelIntoIndexParams{
		Ix:        ix,
		Iy:        iy,
		ColorRgb:  colorRgb,
		UpdatedAt: pgtype.Timestamptz{Time: time.Now(), Valid: true},
	})
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *Store) BulkPlacePixels(ctx context.Context, pixels []database.PutPixelIntoIndexParams) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	for _, pixel := range pixels {
		pixel.UpdatedAt = pgtype.Timestamptz{Time: time.Now(), Valid: true}
		err = qtx.PutPixelIntoIndex(ctx, pixel)
		if err != nil {
			return err
		}
		err = qtx.RecordPixelByIndex(ctx, database.RecordPixelByIndexParams{
			Time:     pgtype.Timestamptz{Time: time.Now(), Valid: true},
			Ix:       pixel.Ix,
			Iy:       pixel.Iy,
			ColorRgb: pixel.ColorRgb,
			UserID:   pgtype.UUID{Valid: false},
		})
		if err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}
