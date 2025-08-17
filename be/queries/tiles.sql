

-- name: CreateTile :one
INSERT INTO tiles (tile_x, tile_y)
VALUES (sqlc.arg('tile_x'), sqlc.arg('tile_y'))
ON CONFLICT (tile_x, tile_y) DO NOTHING
RETURNING id;

-- name: GetTile :one
SELECT * FROM tiles WHERE tile_x = sqlc.arg('tile_x') AND tile_y = sqlc.arg('tile_y');

-- name: GetTileByID :one
SELECT * FROM tiles WHERE id = sqlc.arg('id');
-- name: GetOrCreateTile :one
INSERT INTO tiles (tile_x, tile_y)
VALUES ($1, $2)
ON CONFLICT (tile_x, tile_y) DO UPDATE
SET updated_at = NOW()
RETURNING id, tile_x, tile_y, updated_at;


-- name: GetTilesInWindow :many
SELECT * FROM tiles WHERE tile_x >= sqlc.arg('ix_min') AND tile_x <= sqlc.arg('ix_max') AND tile_y >= sqlc.arg('iy_min') AND tile_y <= sqlc.arg('iy_max');