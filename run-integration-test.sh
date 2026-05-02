#!/bin/bash
set -e

PROJECT_DIR="/Users/admin/Desktop/linkedin-agent"
cd "$PROJECT_DIR"

echo "========================================================================"
echo "LINKEDIN AGENT - FULL STACK INTEGRATION TEST"
echo "========================================================================"
echo ""

# Clean up any existing processes
echo "[1] Cleaning up existing processes..."
pkill -f "uvicorn python_api" || true
pkill -f "node.*server/index.js" || true
sleep 2
echo "  ✓ Old processes cleaned"

# Start Python API on port 8000
echo ""
echo "[2] Starting Python API (FastAPI)..."
source venv/bin/activate
export PYTHONPATH=.
python -m uvicorn python_api.main:app --host 0.0.0.0 --port 8000 --log-level warning &
PYTHON_PID=$!
sleep 4  # Give API time to start
echo "  ✓ Python API started (PID: $PYTHON_PID)"

# Check Python API is responding
echo ""
echo "[3] Testing Python API health..."
for i in {1..5}; do
  if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    echo "  ✓ Python API is responding"
    break
  fi
  if [ $i -eq 5 ]; then
    echo "  ✗ Python API health check failed"
    kill $PYTHON_PID 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

# Install Node dependencies if needed
echo ""
echo "[4] Checking Node dependencies..."
if [ ! -d "server/node_modules" ]; then
  echo "  Installing server dependencies..."
  cd server
  npm install
  cd ..
fi
echo "  ✓ Server dependencies ready"

# Start Express server on port 5000
echo ""
echo "[5] Starting Express Gateway..."
cd server
export NODE_ENV=development
export PYTHON_API_URL=http://localhost:8000
node index.js &
EXPRESS_PID=$!
sleep 3
cd ..
echo "  ✓ Express server started (PID: $EXPRESS_PID)"

# Check Express API is responding  
echo ""
echo "[6] Testing Express Gateway health..."
for i in {1..5}; do
  if curl -s http://localhost:5000/api/health > /dev/null 2>&1; then
    echo "  ✓ Express Gateway is responding"
    break
  fi
  if [ $i -eq 5 ]; then
    echo "  ✗ Express Gateway health check failed"
    kill $PYTHON_PID $EXPRESS_PID 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

# Run API integration tests
echo ""
echo "[7] Running API Integration Tests..."
python3 << 'PYTEST'
import requests
import json
import time

BASE_URL = "http://localhost:5000"
tests_passed = 0
tests_failed = 0

def test_endpoint(name, method, path, expected_status=200, json_data=None, timeout=5):
    global tests_passed, tests_failed
    try:
        if method == "GET":
            resp = requests.get(f"{BASE_URL}{path}", timeout=timeout)
        elif method == "POST":
            resp = requests.post(f"{BASE_URL}{path}", json=json_data, timeout=timeout)
        elif method == "DELETE":
            resp = requests.delete(f"{BASE_URL}{path}", timeout=timeout)
        
        if resp.status_code == expected_status:
            print(f"  ✓ {name}")
            tests_passed += 1
            return resp
        else:
            print(f"  ✗ {name}: Expected {expected_status}, got {resp.status_code}")
            tests_failed += 1
            return None
    except Exception as e:
        print(f"  ✗ {name}: {e}")
        tests_failed += 1
        return None

# Test basic endpoints
test_endpoint("Express Health", "GET", "/api/health", 200)
test_endpoint("Posts List", "GET", "/api/posts", 200)
test_endpoint("Auth Status", "GET", "/api/auth/status", 200)
test_endpoint("Memory Status", "GET", "/api/memory/status", 200)

# Test invalid requests
test_endpoint("Invalid Post ID", "GET", "/api/posts/99999", 404)

# Test input validation
resp = test_endpoint(
    "Agent Start with invalid input",
    "POST",
    "/api/agent/start",
    expected_status=400,
    json_data={"user_idea": "", "thread_id": "test"}
)

# Test valid agent start (with longer timeout for LLM)
print("  Testing agent start (may take 30-60 seconds if Ollama is running)...")
resp = test_endpoint(
    "Agent Start with valid input",
    "POST", 
    "/api/agent/start",
    expected_status=200,
    json_data={"user_idea": "Test LinkedIn post idea", "thread_id": f"test-{int(time.time())}"},
    timeout=90
)

print("")
print("="*72)
print(f"RESULTS: {tests_passed} passed, {tests_failed} failed")
print("="*72)

PYTEST

# Cleanup
echo ""
echo "[8] Cleaning up..."
kill $PYTHON_PID 2>/dev/null || true
kill $EXPRESS_PID 2>/dev/null || true
sleep 2

echo ""
echo "========================================================================"
echo "✓ INTEGRATION TEST COMPLETE"
echo "========================================================================"
