import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/strawberry';
const PORT = process.env.PORT || 4000;

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
  });
