const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const pythonClient = require('../config/pythonClient');
const Post = require('../models/Post');
const { v4: uuidv4 } = require('uuid');

// POST /start
router.post('/start', asyncHandler(async (req, res) => {
  const { user_idea, thread_id: clientThreadId } = req.body;
  if (!user_idea || typeof user_idea !== 'string') {
    return res.status(400).json({ error: 'user_idea is required' });
  }

  // Use the thread_id provided by the frontend (AgentContext), or generate a new one
  const thread_id = clientThreadId || uuidv4();
  
  // Save initial Post to MongoDB: { threadId, userIdea, status: 'generating' }
  const newPost = new Post({ threadId: thread_id, userIdea: user_idea, status: 'generating' });
  await newPost.save();

  // Call pythonClient.post('/api/agent/start', { user_idea, thread_id })
  const pythonResponse = await pythonClient.post('/api/agent/start', { user_idea, thread_id });
  
  return res.json({ thread_id, state: pythonResponse.data });
}));

// POST /feedback
router.post('/feedback', asyncHandler(async (req, res) => {
  const { thread_id, feedback } = req.body;
  if (!thread_id || !feedback) {
    return res.status(400).json({ error: 'thread_id and feedback are required' });
  }

  const pythonResponse = await pythonClient.post('/api/agent/feedback', { thread_id, feedback });
  return res.json(pythonResponse.data);
}));

// POST /select-draft
router.post('/select-draft', asyncHandler(async (req, res) => {
  const { thread_id, draft_index } = req.body;
  if (!thread_id || draft_index === undefined) {
    return res.status(400).json({ error: 'thread_id and draft_index are required' });
  }

  const pythonResponse = await pythonClient.post('/api/agent/select-draft', { thread_id, draft_index });
  
  // Update MongoDB Post: find by threadId, set selectedDraft and status
  const aiState = pythonResponse.data;
  await Post.findOneAndUpdate(
    { threadId: thread_id },
    { 
      selectedDraft: aiState.selected_draft,
      status: 'awaiting_approval'
    }
  );

  return res.json(pythonResponse.data);
}));

// POST /approve
router.post('/approve', asyncHandler(async (req, res) => {
  const { thread_id, scheduled_at } = req.body;
  if (!thread_id || !scheduled_at) {
    return res.status(400).json({ error: 'thread_id and scheduled_at are required' });
  }

  const pythonResponse = await pythonClient.post('/api/agent/approve', { thread_id, scheduled_at });
  
  // Update MongoDB Post: set approvedText, scheduledAt, status='scheduled'
  const aiState = pythonResponse.data;
  await Post.findOneAndUpdate(
    { threadId: thread_id },
    { 
      approvedText: aiState.selected_draft, 
      scheduledAt: new Date(scheduled_at), 
      status: aiState.status === 'posted' ? 'posted' : 'scheduled'
    }
  );

  return res.json(pythonResponse.data);
}));

// POST /reset
router.post('/reset', asyncHandler(async (req, res) => {
  return res.json({ thread_id: uuidv4() });
}));

// GET /state/:threadId
router.get('/state/:threadId', asyncHandler(async (req, res) => {
  const { threadId } = req.params;
  const pythonResponse = await pythonClient.get(`/api/agent/state/${threadId}`);
  return res.json(pythonResponse.data);
}));

module.exports = router;
