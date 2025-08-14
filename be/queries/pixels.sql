
-- name: PutPixelIntoIndex :exec
INSERT INTO pixels_current (ix, iy, color_rgb, updated_at, updated_by)
VALUES (sqlc.arg('ix'), sqlc.arg('iy'), sqlc.arg('color_rgb'), sqlc.arg('updated_at'), sqlc.arg('updated_by'))
ON CONFLICT (ix, iy)
DO UPDATE SET color_rgb = EXCLUDED.color_rgb,
              updated_at = EXCLUDED.updated_at,
              updated_by = EXCLUDED.updated_by;

-- name: RecordPixelByIndex :exec
INSERT INTO pixel_history(time, ix, iy, color_rgb, user_id)
VALUES (sqlc.arg('time'), sqlc.arg('ix'), sqlc.arg('iy'), sqlc.arg('color_rgb'), sqlc.arg('user_id'));

-- name: GetPixelsInWindow :many
SELECT * FROM pixels_current WHERE ix >= sqlc.arg('ix_min') AND ix <= sqlc.arg('ix_max') AND iy >= sqlc.arg('iy_min') AND iy <= sqlc.arg('iy_max');

-- name: BulkUpsertPixelsCurrent :exec
WITH src AS (
  SELECT 
    unnest(@ix::int4[])  AS ix,
    unnest(@iy::int4[])  AS iy,
    unnest(@rgb::int4[]) AS color_rgb,
    NOW()                AS updated_at,
    NULLIF(unnest(@u::uuid[]), '00000000-0000-0000-0000-000000000000') AS updated_by
)
INSERT INTO pixels_current (ix, iy, color_rgb, updated_at, updated_by)
SELECT ix, iy, color_rgb, updated_at, updated_by FROM src
ON CONFLICT (ix, iy) DO UPDATE
SET color_rgb = EXCLUDED.color_rgb,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by;

-- name: BulkInsertPixelHistory :exec
WITH src AS (
  SELECT 
    NOW()                AS time,
    unnest(@ix::int4[])  AS ix,
    unnest(@iy::int4[])  AS iy,
    unnest(@rgb::int4[]) AS color_rgb
)
INSERT INTO pixel_history (time, ix, iy, color_rgb, user_id)
SELECT time, ix, iy, color_rgb, NULL::uuid
FROM src;

