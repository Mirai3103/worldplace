package server

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"time"
	"wplacebe/internal/dbpool"
	"wplacebe/internal/store"
	"wplacebe/internal/websocket"

	_ "github.com/joho/godotenv/autoload"
	"github.com/labstack/echo/v4"
	echoSwagger "github.com/swaggo/echo-swagger"
)

type Server struct {
	port int

	store     store.Store
	e         *echo.Echo
	wsManager *websocket.Manager
}

func NewServer() *http.Server {
	port, _ := strconv.Atoi(os.Getenv("PORT"))

	// Create store
	storeInstance := store.New(dbpool.MustCreate(context.Background()))

	// Create WebSocket manager
	wsManager := websocket.NewManager(storeInstance, websocket.DefaultConfig())

	NewServer := &Server{
		port:      port,
		store:     *storeInstance,
		wsManager: wsManager,
	}

	// Declare Server config
	e := echo.New()
	NewServer.e = e
	e.GET("/swagger/*", echoSwagger.WrapHandler)

	// Start WebSocket manager
	NewServer.wsManager.Start()

	NewServer.RegisterRoutes()
	server := &http.Server{
		Addr:         fmt.Sprintf(":%d", NewServer.port),
		Handler:      e,
		IdleTimeout:  time.Minute,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 30 * time.Second,
	}

	return server
}
