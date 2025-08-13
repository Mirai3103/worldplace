package server

import (
	"log"
	"net/http"
	"strconv"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
)

func (s *Server) RegisterRoutes() http.Handler {
	s.e.Use(middleware.CORS())

	s.e.GET("/health", s.healthHandler)
	s.e.GET("/ws", s.websocketHandler)
	s.e.GET("/api/pixels", s.getPixelsInWindowHandler)
	s.e.POST("/api/pixels", s.putPixelIntoIndexHandler)
	s.e.GET("/api/stats", s.getStatsHandler)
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

func (s *Server) getPixelsInWindowHandler(c echo.Context) error {
	ixMin := c.QueryParam("ix_min")
	ixMax := c.QueryParam("ix_max")
	iyMin := c.QueryParam("iy_min")
	iyMax := c.QueryParam("iy_max")

	ixMinInt, err := strconv.Atoi(ixMin)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid ix_min"})
	}
	ixMaxInt, err := strconv.Atoi(ixMax)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid ix_max"})
	}
	iyMinInt, err := strconv.Atoi(iyMin)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid iy_min"})
	}
	iyMaxInt, err := strconv.Atoi(iyMax)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid iy_max"})
	}

	pixels, err := s.store.GetPixelsInWindow(c.Request().Context(), int32(ixMinInt), int32(ixMaxInt), int32(iyMinInt), int32(iyMaxInt))
	if err != nil {
		log.Println("Failed to get pixels in window:", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "Failed to get pixels in window"})
	}

	return c.JSON(http.StatusOK, pixels)
}

func (s *Server) putPixelIntoIndexHandler(c echo.Context) error {
	ix := c.QueryParam("ix")
	iy := c.QueryParam("iy")
	colorRgb := c.QueryParam("color_rgb")

	ixInt, err := strconv.Atoi(ix)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid ix"})
	}
	iyInt, err := strconv.Atoi(iy)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid iy"})
	}
	colorRgbInt, err := strconv.Atoi(colorRgb)
	if err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid color_rgb"})
	}

	err = s.store.PutPixelIntoIndex(c.Request().Context(), int32(ixInt), int32(iyInt), int32(colorRgbInt))
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "Failed to put pixel into index"})
	}

	// Broadcast pixel update via WebSocket
	s.wsManager.BroadcastPixelUpdate(int32(ixInt), int32(iyInt), int32(colorRgbInt))

	return c.JSON(http.StatusOK, map[string]string{"message": "Pixel put into index successfully"})
}

func (s *Server) getStatsHandler(c echo.Context) error {
	stats := s.wsManager.GetStats()
	return c.JSON(http.StatusOK, stats)
}
