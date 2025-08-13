package main

import (
	"context"
	"flag"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"
	"wplacebe/internal/websocket"
)

func main() {
	var (
		serverURL  = flag.String("server", "ws://localhost:8080/ws", "WebSocket server URL")
		numClients = flag.Int("clients", 5, "Number of demo clients to run")
		duration   = flag.Duration("duration", 30*time.Second, "How long to run the demo")
	)
	flag.Parse()

	log.Printf("Starting WebSocket demo with %d clients connecting to %s for %v",
		*numClients, *serverURL, *duration)

	// Setup signal handling for graceful shutdown
	_, cancel := context.WithCancel(context.Background())
	defer cancel()

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		<-sigChan
		log.Println("Received shutdown signal, stopping demo...")
		cancel()
	}()

	// Run demo clients
	websocket.RunMultipleDemoClients(*serverURL, *numClients, *duration)

	log.Println("Demo completed successfully")
}
