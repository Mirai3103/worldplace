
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

