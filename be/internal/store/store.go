package store

import (
	"context"
	"wplacebe/internal/database"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	q  *database.Queries
	db *pgxpool.Pool
}

func New(pool *pgxpool.Pool) *Store {
	return &Store{q: database.New(pool), db: pool}
}

func (s *Store) GetPixelsInWindow(ctx context.Context, ixMin, ixMax, iyMin, iyMax int16) ([]database.PixelsCurrent, error) {
	return s.q.GetPixelsInWindow(ctx, database.GetPixelsInWindowParams{
		IxMin: ixMin,
		IxMax: ixMax,
		IyMin: iyMin,
		IyMax: iyMax,
	})
}

func (s *Store) GetTilesInWindow(ctx context.Context, ixMin, ixMax, iyMin, iyMax int16) ([]database.Tile, error) {
	return s.q.GetTilesInWindow(ctx, database.GetTilesInWindowParams{
		IxMin: ixMin,
		IxMax: ixMax,
		IyMin: iyMin,
		IyMax: iyMax,
	})
}

func (s *Store) PutPixelIntoIndex(ctx context.Context, tileID uuid.UUID, ix, iy int16, color256 []byte) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	qtx := s.q.WithTx(tx)

	if err != nil {
		return err
	}

	err = qtx.UpsetPixelIntoIndex(ctx, database.UpsetPixelIntoIndexParams{
		TileID: tileID,
		Ix:     ix,
		Iy:     iy,
		Color:  color256,
	})
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *Store) BulkPlacePixels(ctx context.Context, pixels []database.UpsetPixelIntoIndexParams) error {
	if len(pixels) == 0 {
		return nil
	}
	tile_id := make([]uuid.UUID, len(pixels))
	ix := make([]int16, len(pixels))
	iy := make([]int16, len(pixels))
	color256 := make([][]byte, len(pixels))

	for i, p := range pixels {
		ix[i], iy[i], color256[i] = p.Ix, p.Iy, p.Color
		tile_id[i] = p.TileID
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	qtx := s.q.WithTx(tx)

	if err := qtx.BulkUpsertPixelsCurrent(ctx, database.BulkUpsertPixelsCurrentParams{
		Ix: ix, Iy: iy, Color: color256, TileID: tile_id,
	}); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *Store) GetTile(ctx context.Context, tileX, tileY int16) (database.Tile, error) {
	return s.q.GetTile(ctx, database.GetTileParams{
		TileX: tileX,
		TileY: tileY,
	})
}

func (s *Store) GetTileByID(ctx context.Context, id uuid.UUID) (database.Tile, error) {
	return s.q.GetTileByID(ctx, id)
}
func (s *Store) GetAllPixelsInTile(ctx context.Context, tileID uuid.UUID) ([]database.PixelsCurrent, error) {
	return s.q.GetPixelsInTile(ctx, tileID)
}

func (s *Store) GetOrCreateTile(ctx context.Context, tileX, tileY int16) (database.Tile, error) {
	return s.q.GetOrCreateTile(ctx, database.GetOrCreateTileParams{
		TileX: tileX,
		TileY: tileY,
	})
}
