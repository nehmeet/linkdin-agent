const express = require('express');
const router = express.Router();
const multer = require('multer');
const FormData = require('form-data');
const asyncHandler = require('../middleware/asyncHandler');
const pythonClient = require('../config/pythonClient');

// Avoid writing files to disk; parse directly into memory
const upload = multer({ storage: multer.memoryStorage() });

// POST /build-index
router.post('/build-index', asyncHandler(async (req, res) => {
  const { posts } = req.body;
  if (!Array.isArray(posts) || posts.length < 5) {
    return res.status(400).json({ error: 'posts must be an array with at least 5 items' });
  }

  const pythonResponse = await pythonClient.post('/api/memory/build-index', { posts });
  return res.json(pythonResponse.data);
}));

// POST /build-index-csv
router.post('/build-index-csv', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'CSV file is required under "file" field' });
  }

  const form = new FormData();
  form.append('file', req.file.buffer, {
    filename: req.file.originalname || 'upload.csv',
    contentType: req.file.mimetype || 'text/csv',
  });

  const pythonResponse = await pythonClient.post('/api/memory/build-index-csv', form, {
    headers: { ...form.getHeaders() }
  });

  return res.json(pythonResponse.data);
}));

// GET /status
router.get('/status', asyncHandler(async (req, res) => {
  const pythonResponse = await pythonClient.get('/api/memory/status');
  return res.json(pythonResponse.data);
}));

module.exports = router;
