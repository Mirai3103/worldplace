CREATE EXTENSION IF NOT EXISTS timescaledb;

-- Người dùng
CREATE TABLE IF NOT EXISTS users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Bảng trạng thái hiện tại
CREATE TABLE IF NOT EXISTS pixels_current (
  ix           integer NOT NULL,
  iy           integer NOT NULL,
  color_rgb    integer NOT NULL CHECK (color_rgb >= 0 AND color_rgb <= 16777215), -- 0x000000 ~ 0xFFFFFF
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid,
  PRIMARY KEY (ix, iy)
);

-- Lịch sử thay đổi
CREATE TABLE IF NOT EXISTS pixel_history (
  time         timestamptz NOT NULL,
  ix           integer NOT NULL,
  iy           integer NOT NULL,
  color_rgb    integer NOT NULL CHECK (color_rgb >= 0 AND color_rgb <= 16777215),
  user_id      uuid,
  CONSTRAINT pixel_history_pk PRIMARY KEY (time, ix, iy)
);

SELECT create_hypertable('pixel_history', by_range('time'), if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS idx_pixels_current_ix_iy ON pixels_current (ix, iy);
CREATE INDEX IF NOT EXISTS idx_pixel_history_ix_iy_time ON pixel_history (ix, iy, time DESC);

ALTER TABLE pixel_history SET (
  timescaledb.compress,
  timescaledb.compress_orderby = 'time DESC',
  timescaledb.compress_segmentby = 'ix, iy'
);
SELECT add_compression_policy('pixel_history', INTERVAL '1 day', if_not_exists => TRUE);
SELECT add_retention_policy('pixel_history', INTERVAL '90 days', if_not_exists => TRUE);

-- Web Mercator helpers
CREATE OR REPLACE FUNCTION wm_radius() RETURNS double precision
LANGUAGE SQL IMMUTABLE AS $$ SELECT 6378137.0::double precision $$;

CREATE OR REPLACE FUNCTION deg2rad(d double precision)
RETURNS double precision LANGUAGE SQL IMMUTABLE AS $$ SELECT d * pi() / 180.0 $$;

CREATE OR REPLACE FUNCTION wm_lnglat_to_meters_x(lng double precision)
RETURNS double precision LANGUAGE SQL IMMUTABLE AS $$
  SELECT wm_radius() * deg2rad(lng)
$$;

CREATE OR REPLACE FUNCTION wm_lnglat_to_meters_y(lat double precision)
RETURNS double precision LANGUAGE SQL IMMUTABLE AS $$
  SELECT wm_radius() * ln(tan(pi()/4.0 + deg2rad(lat)/2.0))
$$;

CREATE OR REPLACE FUNCTION wm_meter_to_index(m double precision, side_m double precision)
RETURNS integer LANGUAGE SQL IMMUTABLE AS $$
  SELECT floor(m / side_m)::integer
$$;

-- API: ghi pixel từ lng/lat
CREATE OR REPLACE FUNCTION record_pixel_by_lnglat(
  p_user_id uuid,
  p_lng double precision,
  p_lat double precision,
  p_color_rgb integer,
  p_pixel_area_m2 double precision DEFAULT 10000
) RETURNS TABLE(ix integer, iy integer, color_rgb integer, updated_at timestamptz)
LANGUAGE plpgsql
AS $$
DECLARE
  v_side double precision := sqrt(p_pixel_area_m2);
  mx double precision;
  my double precision;
  vx integer;
  vy integer;
  nowt timestamptz := now();
BEGIN
  -- web mercator meters
  mx := wm_lnglat_to_meters_x(p_lng);
  my := wm_lnglat_to_meters_y(p_lat);

  -- grid index
  vx := wm_meter_to_index(mx, v_side);
  vy := wm_meter_to_index(my, v_side);

  -- upsert current
  INSERT INTO pixels_current(ix, iy, color_rgb, updated_at, updated_by)
  VALUES (vx, vy, p_color_rgb, nowt, p_user_id)
  ON CONFLICT (ix, iy)
  DO UPDATE SET color_rgb = EXCLUDED.color_rgb,
                updated_at = EXCLUDED.updated_at,
                updated_by = EXCLUDED.updated_by;

  -- append history
  INSERT INTO pixel_history(time, ix, iy, color_rgb, user_id)
  VALUES (nowt, vx, vy, p_color_rgb, p_user_id);

  RETURN QUERY
  SELECT vx, vy, p_color_rgb, nowt;
END $$;

-- API: ghi pixel từ ix/iy
CREATE OR REPLACE FUNCTION record_pixel_by_index(
  p_user_id uuid,
  p_ix integer,
  p_iy integer,
  p_color_rgb integer
) RETURNS TABLE(ix integer, iy integer, color_rgb integer, updated_at timestamptz)
LANGUAGE plpgsql
AS $$
DECLARE
  nowt timestamptz := now();
BEGIN
  INSERT INTO pixels_current(ix, iy, color_rgb, updated_at, updated_by)
  VALUES (p_ix, p_iy, p_color_rgb, nowt, p_user_id)
  ON CONFLICT (ix, iy)
  DO UPDATE SET color_rgb = EXCLUDED.color_rgb,
                updated_at = EXCLUDED.updated_at,
                updated_by = EXCLUDED.updated_by;

  INSERT INTO pixel_history(time, ix, iy, color_rgb, user_id)
  VALUES (nowt, p_ix, p_iy, p_color_rgb, p_user_id);

  RETURN QUERY
  SELECT p_ix, p_iy, p_color_rgb, nowt;
END $$;

-- API: lấy pixel theo vùng
CREATE OR REPLACE FUNCTION get_pixels_in_window(
  p_ix_min integer, p_ix_max integer,
  p_iy_min integer, p_iy_max integer
) RETURNS TABLE(ix integer, iy integer, color_rgb integer, updated_at timestamptz)
LANGUAGE SQL STABLE
AS $$
  SELECT ix, iy, color_rgb, updated_at
  FROM pixels_current
  WHERE ix BETWEEN p_ix_min AND p_ix_max
    AND iy BETWEEN p_iy_min AND p_iy_max
$$;