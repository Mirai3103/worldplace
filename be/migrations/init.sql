CREATE EXTENSION IF NOT EXISTS timescaledb;


-- Bảng trạng thái hiện tại
CREATE TABLE IF NOT EXISTS pixels_current (
  tile_id uuid NOT NULL,
  ix           smallint NOT NULL,
  iy           smallint NOT NULL,
  -- 256 color
  color    bytea NOT NULL,
  PRIMARY KEY (tile_id, ix, iy)
);

-- Bảng tiles
CREATE TABLE IF NOT EXISTS tiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tile_x           smallint NOT NULL,
  tile_y           smallint NOT NULL,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE tiles
ADD CONSTRAINT tiles_tilex_tiley_unique UNIQUE (tile_x, tile_y);