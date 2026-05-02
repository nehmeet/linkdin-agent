const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI;
    
    if (!mongoURI) {
      console.error('❌ MONGODB_URI is not defined in environment variables');
      console.error('💡 Add MONGODB_URI=mongodb://localhost:27017/linkedin_agent to your .env file');
      process.exit(1);
    }

    console.log(`🔌 Connecting to MongoDB at ${mongoURI.split('@')[0]}...`);
    const conn = await mongoose.connect(mongoURI);
    console.log(`✅ MongoDB connected: ${conn.connection.host}`);
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    console.error('💡 Make sure MongoDB is running: brew services start mongodb-community');
    process.exit(1);
  }
};

module.exports = connectDB;
