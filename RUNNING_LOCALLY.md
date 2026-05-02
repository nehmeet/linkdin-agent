# 🚀 Local Development Guide

This guide helps you run the LinkedIn Agent locally with all services working correctly.

## Prerequisites

- **Node.js** (v18+) and npm
- **Python** (3.10+)
- **MongoDB** (running locally)
- **Make** (should be pre-installed on macOS/Linux)

## Quick Start

### 1. Install Dependencies

```bash
cd /Users/admin/Desktop/linkedin-agent
make install
```

This will:
- Create a Python virtual environment
- Install Python dependencies from `requirements.txt`
- Install Node dependencies for Express server
- Install Node dependencies for React client

### 2. Start MongoDB

```bash
# macOS with Homebrew
brew services start mongodb-community

# Verify it's running
pgrep -fl mongod
```

### 3. Start All Services

```bash
make all
```

This starts all three services concurrently:
- **Python API**: http://localhost:8000
- **Express API**: http://localhost:5000
- **React Client**: http://localhost:3000

### 4. Access the Application

Open your browser and navigate to:
```
http://localhost:3000
```

You should see the LinkedIn Agent UI with no console errors!

## Testing

Run the automated test suite:

```bash
./scripts/test-local.sh
```

Expected output:
```
✓ Python API (port 8000) is running
✓ Express API (port 5000) is running
✓ React Client (port 3000) is running

🔍 Testing API Endpoints...
✓ Express Health - HTTP 200
✓ Express Auth Status - HTTP 200
✓ Express Memory Status - HTTP 200
...

🎉 All tests passed! Your local setup is working correctly.
```

## Individual Service Commands

### Python API Only
```bash
make python-api
```

### Express Server Only
```bash
make server
```

### React Client Only
```bash
make client
```

### Worker (APScheduler)
```bash
make worker
```
Runs on port 8001. Keep this running for future-dated scheduled posts; it polls every 15s and publishes when due.

## Troubleshooting

### Issue: 404 Not Found errors in console

**Solution:** This should be fixed now! If you still see them:
1. Verify you pulled the latest changes
2. Check that API files don't have `/api` prefix in paths
3. Confirm `.env` has `VITE_API_URL=/api`

### Issue: MongoDB connection error

**Solution:**
```bash
# Start MongoDB
brew services start mongodb-community

# Check if running
pgrep -fl mongod

# Verify .env has correct URI
grep MONGODB_URI .env
```

Expected output: `MONGODB_URI=mongodb://localhost:27017/linkedin_agent`

### Issue: Python API won't start

**Solution:**
```bash
# Reinstall Python dependencies
cd /Users/admin/Desktop/linkedin-agent
rm -rf venv
make install

# Verify Python version
./venv/bin/python --version
```

### Issue: "Cannot find module" errors

**Solution:**
```bash
# Reinstall Node dependencies
cd server && rm -rf node_modules && npm install
cd ../client && rm -rf node_modules && npm install
```

## Environment Configuration

The `.env` file in the project root contains all configuration:

```env
# MongoDB (required)
MONGODB_URI=mongodb://localhost:27017/linkedin_agent

# Frontend API URL (do not add /api twice!)
VITE_API_URL=/api

# LLM Provider
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434

# FAISS Memory Indexes
FAISS_INDEX_PATH=./memory/linkedin_index.faiss
POSTS_STORE_PATH=./memory/posts_store.pkl
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         Browser                             │
│                   http://localhost:3000                     │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ GET /api/auth/status
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    Vite Dev Server                          │
│                   (client/vite.config.js)                   │
│                                                             │
│  Proxy: /api → http://localhost:5000                        │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ GET /api/auth/status
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    Express API                              │
│                   http://localhost:5000                     │
│                   (server/index.js)                         │
│                                                             │
│  Routes:                                                    │
│  - /api/auth/*    → Auth routes                             │
│  - /api/agent/*   → Agent routes → Python API               │
│  - /api/memory/*  → Memory routes → Python API              │
│  - /api/posts/*   → Posts routes (MongoDB)                  │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ For agent/memory requests
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    Python FastAPI                           │
│                   http://localhost:8000                     │
│                   (python_api/main.py)                      │
│                                                             │
│  - LangGraph agent                                          │
│  - FAISS memory/RAG                                         │
│  - LLM integration (Ollama/Groq)                            │
└─────────────────────────────────────────────────────────────┘
```

## API Endpoints

### Express API (http://localhost:5000)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Health check |
| `/api/auth/status` | GET | Auth status |
| `/api/auth/cookie` | POST | Save cookie auth |
| `/api/posts` | GET | Get posts |
| `/api/posts/stats` | GET | Get post statistics |
| `/api/agent/start` | POST | Start agent workflow |
| `/api/agent/feedback` | POST | Send feedback |
| `/api/memory/status` | GET | Memory index status |

### Python API (http://localhost:8000)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Health check |
| `/api/agent/start` | POST | Start LangGraph agent |
| `/api/agent/feedback` | POST | Agent feedback |
| `/api/memory/status` | GET | FAISS index status |
| `/api/memory/build-index` | POST | Build FAISS index |

## Recent Fixes Applied

✅ **Fixed double `/api/api/*` routing bug**  
   - Removed `/api` prefix from all client API files
   - Now correctly routes to `/api/auth/status` instead of `/api/api/auth/status`

✅ **Enhanced MongoDB error handling**  
   - Added validation for MONGODB_URI
   - Better error messages when connection fails

✅ **Verified Makefile installation**  
   - Confirmed `make install` works correctly
   - All dependencies install properly

✅ **Confirmed FAISS index exists**  
   - Index files present in `memory/` directory
   - Memory endpoints returning correct status

## Logs Location

- **Express logs**: Console output when running `make server`
- **Python logs**: Console output when running `make python-api`
- **React logs**: Console output when running `make client`

## Clean Restart

If you need to completely reset everything:

```bash
# Stop all services (Ctrl+C in the make all terminal)

# Clean Python environment
rm -rf venv

# Clean Node modules
rm -rf node_modules server/node_modules client/node_modules

# Reinstall everything
make install

# Restart services
make all
```

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Run `./scripts/test-local.sh` to identify failing components
3. Check logs in the console output
4. Verify `.env` configuration matches this guide

---

**Last Updated:** 2026-03-30  
**Status:** ✅ All services tested and working
