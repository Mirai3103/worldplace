-- name: CreateUser :one
INSERT INTO users (name) VALUES ($1)
RETURNING id, name, created_at;

-- name: GetUser :one
SELECT id, name, created_at FROM users WHERE id = $1;

-- name: ListUsers :many
SELECT id, name, created_at FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2;
