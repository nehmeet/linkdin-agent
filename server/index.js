const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const path = require('path');

// Load server/.env first, then fallback to repo-root .env for local setups.
require('dotenv').config();
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const connectDB = require('./config/db');

connectDB();

const isProd = process.env.NODE_ENV === 'production';

// Explicitly register models to ensure collections/indexes build on start
require('./models/Post');
require('./models/ScheduledJob');

const app = express();

app.use(helmet());
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(morgan('dev'));
app.use(express.json());

const rateLimit = require('express-rate-limit');
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 100 : 1000000,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

const agentLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 10 : 100000,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/agent/start', agentLimiter);

app.use('/api/agent',  require('./routes/agent'));
app.use('/api/memory', require('./routes/memory'));
app.use('/api/auth',   require('./routes/auth'));
app.use('/api/posts',  require('./routes/posts'));

app.get('/api/health', (req, res) =>
  res.json({ status: 'ok', service: 'express', port: process.env.PORT })
);

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  app.get('*', (req, res) =>
    res.sendFile(path.join(__dirname, '../client/dist/index.html'))
  );
}

app.use(require('./middleware/errorHandler'));

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => console.log(`Express running on port ${PORT}`));
