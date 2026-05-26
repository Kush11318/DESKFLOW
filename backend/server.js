import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import ticketRouter from './routes/tickets.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/deskflow';

// Middleware
app.use(cors({
  origin: '*', // Allow all origins for the assessment deployment, standard practice
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Routes
app.use('/tickets', ticketRouter);

// Root health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    message: 'DeskFlow Backend Support Ticket Triage Board API is operational',
    timestamp: new Date()
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'An internal server error occurred',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Connect to MongoDB & Start Server
const connectDatabase = async () => {
  try {
    mongoose.set('strictQuery', false);
    await mongoose.connect(MONGODB_URI);
    console.log('Successfully connected to MongoDB.');
    
    app.listen(PORT, () => {
      console.log(`DeskFlow server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Database connection failed. Exiting process...', error);
    process.exit(1);
  }
};

connectDatabase();
