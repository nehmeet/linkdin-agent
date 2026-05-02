#!/bin/bash

# LinkedIn Agent - Local Testing Script
# This script verifies all services are running correctly

echo "🧪 LinkedIn Agent - Local Integration Test"
echo "==========================================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counter
PASSED=0
FAILED=0

# Function to test endpoint
test_endpoint() {
    local name=$1
    local url=$2
    local expected_status=${3:-200}
    
    echo -n "Testing $name... "
    
    response=$(curl -s -w "\n%{http_code}" "$url")
    status_code=$(echo "$response" | tail -n 1)
    body=$(echo "$response" | sed '$d')
    
    if [ "$status_code" -eq "$expected_status" ]; then
        echo -e "${GREEN}✓ PASS${NC} (HTTP $status_code)"
        PASSED=$((PASSED + 1))
        return 0
    else
        echo -e "${RED}✗ FAIL${NC} (HTTP $status_code, expected $expected_status)"
        echo "  Response: $body"
        FAILED=$((FAILED + 1))
        return 1
    fi
}

# Check services are running
echo "📡 Checking Services..."
echo ""

# Check Python API
if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Python API (port 8000) is running"
else
    echo -e "${RED}✗${NC} Python API (port 8000) is NOT running"
    echo "  Start with: make python-api"
    exit 1
fi

# Check Express API
if curl -s http://localhost:5000/api/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Express API (port 5000) is running"
else
    echo -e "${RED}✗${NC} Express API (port 5000) is NOT running"
    echo "  Start with: make server"
    exit 1
fi

# Check React client
if curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} React Client (port 3000) is running"
else
    echo -e "${RED}✗${NC} React Client (port 3000) is NOT running"
    echo "  Start with: make client"
    exit 1
fi

echo ""
echo "🔍 Testing API Endpoints..."
echo ""

# Test Express endpoints directly
echo "Express Direct Endpoints:"
test_endpoint "Express Health" "http://localhost:5000/api/health"
test_endpoint "Express Auth Status" "http://localhost:5000/api/auth/status"
test_endpoint "Express Memory Status" "http://localhost:5000/api/memory/status"
test_endpoint "Express Posts Stats" "http://localhost:5000/api/posts/stats"

echo ""

# Test through Vite proxy (simulates browser requests)
echo "Frontend Proxied Endpoints (through Vite):"
test_endpoint "Frontend Auth Status" "http://localhost:3000/api/auth/status"
test_endpoint "Frontend Memory Status" "http://localhost:3000/api/memory/status"
test_endpoint "Frontend Posts Stats" "http://localhost:3000/api/posts/stats"
test_endpoint "Frontend Health" "http://localhost:3000/api/health"

echo ""

# Test Python API directly
echo "Python API Endpoints:"
test_endpoint "Python Health" "http://localhost:8000/api/health"
test_endpoint "Python Memory Status" "http://localhost:8000/api/memory/status"

echo ""
echo "==========================================="
echo "📊 Test Results"
echo "==========================================="
echo -e "${GREEN}Passed: $PASSED${NC}"
echo -e "${RED}Failed: $FAILED${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}🎉 All tests passed! Your local setup is working correctly.${NC}"
    exit 0
else
    echo -e "${RED}❌ Some tests failed. Please check the errors above.${NC}"
    exit 1
fi
