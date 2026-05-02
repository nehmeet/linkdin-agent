const express = require('express');
const router = express.Router();
const { isValidObjectId } = require('mongoose');
const pythonClient = require('../config/pythonClient');
const asyncHandler = require('../middleware/asyncHandler');
const Post = require('../models/Post');

// GET /
router.get('/', asyncHandler(async (req, res) => {
  const limitRaw = parseInt(req.query.limit, 10);
  const offsetRaw = parseInt(req.query.offset, 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
  const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;

  const query = { isDeleted: false };
  const [posts, total] = await Promise.all([
    Post.find(query).sort({ createdAt: -1 }).skip(offset).limit(limit),
    Post.countDocuments(query)
  ]);

  return res.json({ posts, total, limit, offset });
}));

// GET /stats
router.get('/stats', asyncHandler(async (req, res) => {
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  const [total, posted, scheduled, thisWeek] = await Promise.all([
    Post.countDocuments({ isDeleted: false }),
    Post.countDocuments({ isDeleted: false, status: 'posted' }),
    Post.countDocuments({ isDeleted: false, status: 'scheduled' }),
    Post.countDocuments({ isDeleted: false, createdAt: { $gte: oneWeekAgo } })
  ]);

  return res.json({ total, posted, scheduled, thisWeek });
}));

// POST /publish/:id  — manual publish helper (sets postedAt=now, status=posted)
router.post('/publish/:id', asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid post id' });
  }
  const post = await Post.findById(req.params.id);
  if (!post || post.isDeleted) {
    return res.status(404).json({ error: 'Post not found' });
  }
  const text = post.approvedText || post.selectedDraft || post.draft1 || post.draft2 || post.draft3;
  if (!text) {
    return res.status(400).json({ error: 'No approved text to publish' });
  }

  // Attempt real LinkedIn publish via Python backend
  const pythonResp = await pythonClient.post('/api/agent/publish-now', {
    text,
    thread_id: post.threadId
  });
  const dispatch = pythonResp.data;

  if (dispatch.status !== 'posted') {
    return res.status(502).json({ error: 'LinkedIn publish failed', detail: dispatch.message || dispatch });
  }

  post.status = 'posted';
  post.postedAt = new Date();
  await post.save();
  return res.json({ status: 'posted', postedAt: post.postedAt, dispatch });
}));

// GET /:id
router.get('/:id', asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid post id' });
  }
  const post = await Post.findById(req.params.id);
  if (!post || post.isDeleted) {
    return res.status(404).json({ error: 'Post not found' });
  }
  return res.json(post);
}));

// PUT /:id
router.put('/:id', asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid post id' });
  }
  
  const { approvedText } = req.body;
  if (!approvedText) {
    return res.status(400).json({ error: 'approvedText is required' });
  }

  const post = await Post.findById(req.params.id);
  if (!post || post.isDeleted) {
    return res.status(404).json({ error: 'Post not found' });
  }

  post.approvedText = approvedText;
  await post.save();
  return res.json({ status: 'updated', post });
}));

// DELETE /:id
router.delete('/:id', asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid post id' });
  }
  const post = await Post.findByIdAndUpdate(req.params.id, { isDeleted: true });
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }
  return res.json({ status: 'deleted' });
}));

// POST /mark-posted — mark a post as posted by threadId (used by scheduler worker)
router.post('/mark-posted', asyncHandler(async (req, res) => {
  const { threadId, postedAt } = req.body || {};
  if (!threadId) {
    return res.status(400).json({ error: 'threadId is required' });
  }
  const post = await Post.findOneAndUpdate(
    { threadId, isDeleted: false },
    { status: 'posted', postedAt: postedAt ? new Date(postedAt) : new Date() },
    { new: true }
  );
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }
  return res.json({ status: 'posted', postId: post._id, threadId: post.threadId, postedAt: post.postedAt });
}));
// POST /schedule/:id — schedule a post for a specific time
router.post('/schedule/:id', asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid post id' });
  }
  const { scheduled_at } = req.body || {};
  if (!scheduled_at) {
    return res.status(400).json({ error: 'scheduled_at is required (ISO 8601)' });
  }
  const post = await Post.findById(req.params.id);
  if (!post || post.isDeleted) {
    return res.status(404).json({ error: 'Post not found' });
  }
  const text = post.approvedText || post.selectedDraft || post.draft1 || post.draft2 || post.draft3;
  if (!text) {
    return res.status(400).json({ error: 'No draft text available to schedule' });
  }

  post.status = 'scheduled';
  post.scheduledAt = new Date(scheduled_at);
  post.approvedText = text;
  await post.save();
  return res.json({ status: 'scheduled', scheduledAt: post.scheduledAt, postId: post._id });
}));

module.exports = router;
