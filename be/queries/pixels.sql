
-- name: UpsetPixelIntoIndex :exec
INSERT INTO pixels_current (tile_id, ix, iy, color)
VALUES (sqlc.arg('tile_id'), sqlc.arg('ix'), sqlc.arg('iy'), sqlc.arg('color'))
ON CONFLICT (tile_id, ix, iy)
DO UPDATE SET color = EXCLUDED.color;

-- name: GetPixelsInWindow :many
SELECT * FROM pixels_current WHERE tile_id = sqlc.arg('tile_id') AND ix >= sqlc.arg('ix_min') AND ix <= sqlc.arg('ix_max') AND iy >= sqlc.arg('iy_min') AND iy <= sqlc.arg('iy_max');

-- name: BulkUpsertPixelsCurrent :exec

WITH src AS (
  SELECT 
    unnest(@tile_id::uuid[])  AS tile_id,
    unnest(@ix::smallint[])  AS ix,
    unnest(@iy::smallint[])  AS iy,
    unnest(@color::bytea[]) AS color
)
INSERT INTO pixels_current (tile_id, ix, iy, color)
SELECT tile_id, ix, iy, color FROM src
ON CONFLICT (tile_id, ix, iy) DO UPDATE SET color = EXCLUDED.color;

-- name: GetPixelsInTile :many
SELECT * FROM pixels_current WHERE tile_id = sqlc.arg('tile_id');