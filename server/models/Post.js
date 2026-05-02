const mongoose = require('mongoose');

const PostSchema = new mongoose.Schema({
  threadId: { type: String, required: true, index: true },
  userIdea: { type: String, required: true },
  draft1: String,
  draft2: String,
  draft3: String,
  selectedDraft: String,
  approvedText: String,
  status: {
    type: String,
    enum: ['generating', 'awaiting_feedback', 'awaiting_approval',
      'scheduled', 'posted', 'error'],
    default: 'generating'
  },
  scheduledAt: Date,
  postedAt: Date,
  isDeleted: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Post', PostSchema);
