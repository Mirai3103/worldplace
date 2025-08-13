package main

import (
	"context"
	"fmt"
	"wplacebe/internal/dbpool"
	"wplacebe/internal/store"

	"github.com/joho/godotenv"
)

func main() {
	godotenv.Load()
	ctx := context.Background()
	pool := dbpool.MustCreate(ctx)
	defer pool.Close()

	st := store.New(pool)

	// create user
	u, err := st.CreateUser(ctx, "alice")
	if err != nil {
		panic(err)
	}
	fmt.Println("user:", u.ID)
}
