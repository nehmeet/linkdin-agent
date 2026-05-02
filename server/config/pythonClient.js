const axios = require('axios');

const pythonClient = axios.create({
  baseURL: process.env.PYTHON_API_URL || 'http://localhost:8000',
  timeout: 120000,   // 2 min — LLM calls can be slow
  headers: { 
    'Content-Type': 'application/json',
    'X-Internal-Key': process.env.INTERNAL_API_KEY || ''
  }
});

pythonClient.interceptors.response.use(
  res => res,
  err => {
    const msg = err.response?.data?.detail || err.message;
    return Promise.reject(new Error(`Python API error: ${msg}`));
  }
);

module.exports = pythonClient;
