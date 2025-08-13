package dbpool

import (
	"context"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
)

func MustCreate(ctx context.Context) *pgxpool.Pool {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		panic("DATABASE_URL is empty")
	}
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		panic(err)
	}
	return pool
}
