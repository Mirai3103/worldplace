# Simple Makefile for a Go project

# Build the application
all: build test

build:
	@echo "Building..."
	
	
	@go build -o main cmd/api/main.go

# Run the application
run:
	@go run cmd/api/main.go
# Create DB container
docker-run:
	@if docker compose up --build 2>/dev/null; then \
		: ; \
	else \
		echo "Falling back to Docker Compose V1"; \
		docker-compose up --build; \
	fi

# Shutdown DB container
docker-down:
	@if docker compose down 2>/dev/null; then \
		: ; \
	else \
		echo "Falling back to Docker Compose V1"; \
		docker-compose down; \
	fi

# Test the application
test:
	@echo "Testing..."
	@go test ./... -v
# Integrations Tests for the application
itest:
	@echo "Running integration tests..."
	@go test ./internal/database -v

# Clean the binary
clean:
	@echo "Cleaning..."
	@rm -f main

# Live Reload
watch:
	@if command -v air > /dev/null; then \
            air; \
            echo "Watching...";\
        else \
            read -p "Go's 'air' is not installed on your machine. Do you want to install it? [Y/n] " choice; \
            if [ "$$choice" != "n" ] && [ "$$choice" != "N" ]; then \
                go install github.com/air-verse/air@latest; \
                air; \
                echo "Watching...";\
            else \
                echo "You chose not to install air. Exiting..."; \
                exit 1; \
            fi; \
        fi

# WebSocket Demo
build-demo:
	@echo "Building WebSocket demo..."
	@go build -o bin/demo_websocket cmd/demo_websocket/main.go

demo-ws: build-demo
	@echo "Running WebSocket demo with 5 clients for 30 seconds..."
	@./bin/demo_websocket -clients=5 -duration=30s

demo-ws-stress: build-demo
	@echo "Running WebSocket stress test with 50 clients for 60 seconds..."
	@./bin/demo_websocket -clients=50 -duration=60s

# WebSocket API Testing
stats:
	@echo "Getting WebSocket stats..."
	@curl -s http://localhost:8080/api/stats | jq '.'

health:
	@echo "Checking server health..."
	@curl -s http://localhost:8080/health

place-pixel:
	@echo "Placing a test pixel..."
	@curl -X POST "http://localhost:8080/api/pixels?ix=100&iy=100&color_rgb=16711680"

get-pixels:
	@echo "Getting pixels in area (0,0) to (200,200)..."
	@curl -s "http://localhost:8080/api/pixels?ix_min=0&ix_max=200&iy_min=0&iy_max=200" | jq '.'

test-ws: build build-demo
	@echo "Testing WebSocket functionality..."
	@echo "1. Starting server in background..."
	@(./main > server.log 2>&1 &)
	@sleep 3
	@echo "2. Running WebSocket demo..."
	@./bin/demo_websocket -clients=3 -duration=10s
	@echo "3. Stopping server..."
	@pkill -f "./main" || true
	@echo "4. WebSocket test completed!"

.PHONY: all build run test clean watch docker-run docker-down itest build-demo demo-ws demo-ws-stress stats health place-pixel get-pixels test-ws

gen-docs:
	@echo "Generating docs..."
	@swag init -g cmd/api/main.go --parseDependency --parseInternal