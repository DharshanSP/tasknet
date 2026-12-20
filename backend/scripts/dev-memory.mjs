/**
 * Local development API backed by an ephemeral in-memory MongoDB.
 * Lets you run the full stack for UI testing without Atlas credentials.
 *
 * Run with: npm run dev:memory
 */
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create({
  instance: { launchTimeout: 120000 },
});

process.env.MONGODB_URI = mongo.getUri('tasknet');
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
process.env.PORT = process.env.PORT || '5000';

const { env } = await import('../src/config/env.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');

await connectDB(env.mongoUri);

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`TaskNet API (in-memory MongoDB) listening on http://localhost:${env.port}`);
});

async function shutdown() {
  server.close(async () => {
    await disconnectDB();
    await mongo.stop();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
