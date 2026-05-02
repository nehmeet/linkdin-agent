const mongoose = require('mongoose');

const ScheduledJobSchema = new mongoose.Schema({
  postId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
  jobId:    { type: String, unique: true },
  fireAt:   Date,
  status:   { type: String, enum: ['pending','done','failed'], default: 'pending' }
}, { timestamps: true });

module.exports = mongoose.model('ScheduledJob', ScheduledJobSchema);
