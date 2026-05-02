const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const pythonClient = require('../config/pythonClient');

// GET /status
router.get('/status', asyncHandler(async (req, res) => {
  const pythonResponse = await pythonClient.get('/api/auth/status');
  return res.json(pythonResponse.data);
}));

// POST /webhook
router.post('/webhook', asyncHandler(async (req, res) => {
  const pythonResponse = await pythonClient.post('/api/auth/webhook', req.body);
  return res.json(pythonResponse.data);
}));

// POST /oauth/start
router.post('/oauth/start', asyncHandler(async (req, res) => {
  const pythonResponse = await pythonClient.post('/api/auth/oauth/start', req.body);
  return res.json(pythonResponse.data);
}));

// POST /oauth/callback
router.post('/oauth/callback', asyncHandler(async (req, res) => {
  const pythonResponse = await pythonClient.post('/api/auth/oauth/callback', req.body);
  return res.json(pythonResponse.data);
}));

// DELETE /disconnect
router.delete('/disconnect', asyncHandler(async (req, res) => {
  const pythonResponse = await pythonClient.delete('/api/auth/disconnect');
  return res.json(pythonResponse.data);
}));

module.exports = router;
