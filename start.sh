#!/bin/bash
# Quick Start Script for LinkedIn Agent
# This script sets up and runs the entire project locally

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

echo "================================"
echo "LinkedIn Agent - Quick Start"
echo "================================"
echo ""

# Check if venv exists
if [ ! -d "venv" ]; then
    echo "📦 Installing dependencies..."
    make install
    echo "✓ Dependencies installed"
    echo ""
fi

# Activate venv
source venv/bin/activate

echo "✓ Virtual environment activated"
echo ""

# Show startup instructions
echo "================================"
echo "Starting Services..."
echo "================================"
echo ""
echo "Running all three services:"
echo "  • Python FastAPI on port 8000"
echo "  • Express gateway on port 5001"
echo "  • React frontend on port 3000"
echo ""
echo "The app will be available at:"
echo "  🌐 http://localhost:3000"
echo ""
echo "Press Ctrl+C to stop all services"
echo ""
echo "================================"
echo ""

# Run all services
make all
