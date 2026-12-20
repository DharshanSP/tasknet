import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Connects Mongoose to MongoDB. Indexes declared on the schemas are created
 * automatically when the models are first used.
 */
export async function connectDB(uri = env.mongoUri) {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Copy backend/.env.example to backend/.env and add your Atlas connection string.',
    );
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB connected (${mongoose.connection.name})`);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
