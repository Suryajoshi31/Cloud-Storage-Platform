import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not defined in environment variables');
  }

  mongoose.set('strictQuery', true);

  // Default to 'stratavault' if the connection URI doesn't include a database path
  const hasDbInUri = /mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(uri);

  await mongoose.connect(uri, {
    ...(hasDbInUri ? {} : { dbName: process.env.MONGODB_DB_NAME || 'stratavault' }),
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`[MongoDB] Connected to ${mongoose.connection.host}/${mongoose.connection.name}`);
}
