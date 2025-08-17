package server

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"log"
	"net/http"
	"strconv"
	"strings"
	"wplacebe/internal/database"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
)

func (s *Server) RegisterRoutes() http.Handler {
	s.e.Use(middleware.CORS())

	s.e.GET("/health", s.healthHandler)
	s.e.GET("/ws", s.websocketHandler)
	s.e.GET("/api/stats", s.getStatsHandler)
	s.e.GET("/api/tiles/:tile_id", s.getTileHandler)
	s.e.POST("/api/pixels/bulk", s.bulkPlacePixelsHandler)
	s.e.GET("/api/tiles/:ix/:iy", s.getTileByIndexHandler)
	return s.e.Server.Handler
}

func (s *Server) healthHandler(c echo.Context) error {
	status := map[string]string{
		"status": "healthy",
	}

	return c.JSON(http.StatusOK, status)
}

func (s *Server) websocketHandler(c echo.Context) error {
	return s.wsManager.HandleWebSocket(c)
}

const (
	W = 1024
	H = 1024
)

func makeGrayPalette256() color.Palette {
	p := make(color.Palette, 256)
	for i := 0; i < 256; i++ {
		p[i] = color.RGBA{uint8(i), uint8(i), uint8(i), 0xFF}
	}
	return p
}
func renderPaletted256(pxs []database.PixelsCurrent) *image.Paletted {
	img := image.NewPaletted(image.Rect(0, 0, W, H), makeGrayPalette256())
	for _, p := range pxs {
		x, y := int(p.Ix), int(p.Iy)
		if x < 0 || x >= W || y < 0 || y >= H || len(p.Color) == 0 {
			continue
		}
		img.SetColorIndex(x, y, p.Color[0]) // lấy 1 byte làm chỉ số màu
	}
	return img
}

// @Summary Get a tile
// @Description Get a tile image by its ID
// @Tags tiles
// @Param tile_id path string true "Tile ID"
// @Produce image/png
// @Success 200 {object} image.Paletted
// @Failure 400 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Router /api/tiles/{tile_id} [get]
func (s *Server) getTileHandler(c echo.Context) error {
	params := c.Param("tile_id")
	log.Println("params", params)
	if !strings.HasSuffix(params, ".png") {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid tile_id"})
	}
	tileId := params[:len(params)-4]
	tileIdInt, err := uuid.Parse(tileId)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid tile_id"})
	}

	pixels, err := s.store.GetAllPixelsInTile(c.Request().Context(), tileIdInt)
	if err != nil {
		log.Println("Failed to get tile:", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "Failed to get tile"})
	}
	// render pixels to png
	img := renderPaletted256(pixels)
	buf := bytes.NewBuffer(nil)
	err = png.Encode(buf, img)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "Failed to encode image"})
	}
	return c.Blob(http.StatusOK, "image/png", buf.Bytes())
}

type Pixel struct {
	IX       int       `json:"ix"`
	IY       int       `json:"iy"`
	Color256 int       `json:"color_256"`
	TileID   uuid.UUID `json:"tile_id"`
}

type BulkPlacePixelsRequest struct {
	Pixels []Pixel `json:"pixels"`
}

// @Summary Bulk place pixels
// @Description Bulk place pixels
// @Tags pixels
// @Accept json
// @Produce json
// @Param request body BulkPlacePixelsRequest true "Request body"
// @Success 200 {object} map[string]string
// @Failure 400 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Router /api/pixels/bulk [post]
func (s *Server) bulkPlacePixelsHandler(c echo.Context) error {
	var req BulkPlacePixelsRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid request"})
	}

	pixels := make([]database.UpsetPixelIntoIndexParams, len(req.Pixels))
	for i, pixel := range req.Pixels {
		pixels[i] = database.UpsetPixelIntoIndexParams{
			TileID: pixel.TileID,
			Ix:     int16(pixel.IX),
			Iy:     int16(pixel.IY),
			Color:  []byte{byte(pixel.Color256)},
		}
	}

	err := s.store.BulkPlacePixels(c.Request().Context(), pixels)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "Failed to place pixels"})
	}

	return c.JSON(http.StatusOK, map[string]string{"message": "Pixels placed successfully"})
}

// @Summary Get a tile by index
// @Description Get a tile by its index
// @Tags tiles
// @Param ix path int true "X index"
// @Param iy path int true "Y index"
// @Produce image/png
// @Success 200 {object} database.Tile
// @Failure 400 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Router /api/tiles/{ix}/{iy} [get]
func (s *Server) getTileByIndexHandler(c echo.Context) error {
	ix := c.Param("ix")
	iy := c.Param("iy")
	ixInt, err := strconv.Atoi(ix)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid ix"})
	}
	iyInt, err := strconv.Atoi(iy)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid iy"})
	}

	tile, err := s.store.GetOrCreateTile(c.Request().Context(), int16(ixInt), int16(iyInt))
	if err != nil {
		log.Println("Failed to get tile:", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "Failed to get tile"})
	}

	return c.JSON(http.StatusOK, tile)
}

func (s *Server) getStatsHandler(c echo.Context) error {
	stats := s.wsManager.GetStats()
	return c.JSON(http.StatusOK, stats)
}
