import mongoose from 'mongoose';

let connectPromise: Promise<typeof mongoose> | null = null;

export function getDb(): Promise<typeof mongoose> {
  if (!connectPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI is not set');
    }
    // Fail in 10s rather than the 30s default when the cluster is
    // unreachable, so requests error out instead of hanging.
    connectPromise = mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 }).catch((err) => {
      connectPromise = null;
      throw err;
    });
  }
  return connectPromise;
}
