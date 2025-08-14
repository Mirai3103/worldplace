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
	if len(pixels) == 0 {
		return nil
	}
	ix := make([]int32, len(pixels))
	iy := make([]int32, len(pixels))
	rgb := make([]int32, len(pixels))
	u := make([]pgtype.UUID, len(pixels))

	for i, p := range pixels {
		ix[i], iy[i], rgb[i] = p.Ix, p.Iy, p.ColorRgb
		u[i] = pgtype.UUID{Valid: false}
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	qtx := s.q.WithTx(tx)

	if err := qtx.BulkUpsertPixelsCurrent(ctx, database.BulkUpsertPixelsCurrentParams{
		Ix: ix, Iy: iy, Rgb: rgb, U: u,
	}); err != nil {
		return err
	}

	if err := qtx.BulkInsertPixelHistory(ctx, database.BulkInsertPixelHistoryParams{
		Ix: ix, Iy: iy, Rgb: rgb,
	}); err != nil {
		return err
	}

	return tx.Commit(ctx)
}
