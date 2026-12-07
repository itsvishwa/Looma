import "server-only";
import { MongoClient, type Db } from "mongodb";

const globalForMongo = globalThis as unknown as {
  __loomaMongo?: { client: MongoClient; db: Promise<Db> };
};

async function init(client: MongoClient, dbName?: string): Promise<Db> {
  await client.connect();
  const db = client.db(dbName); // by default the name comes from the connection string (defaults to "test")
  await Promise.all([
    db.collection("transactions").createIndex({ date: -1, createdAt: -1 }),
    db.collection("transactions").createIndex({ "postings.accountId": 1, date: -1 }),
    db.collection("transactions").createIndex({ categoryId: 1, date: -1 }),
    db.collection("loginAttempts").createIndex({ at: 1 }, { expireAfterSeconds: 60 * 60 }),
    // A recurring item can post each date only once, even if two requests race.
    db.collection("transactions").createIndex(
      { recurringId: 1, recurringDate: 1 },
      { unique: true, partialFilterExpression: { recurringId: { $exists: true } } },
    ),
    db.collection("transactions").createIndex({ importFingerprint: 1 }, { sparse: true }),
    db.collection("transactions").createIndex({ importBatchId: 1 }, { sparse: true }),
    db.collection("recurring").createIndex({ nextDate: 1 }),
    db.collection("budgets").createIndex({ categoryId: 1 }, { unique: true }),
    db.collection("transactions").createIndex({ personId: 1, date: -1 }, { sparse: true }),
    db.collection("transactions").createIndex({ loanId: 1 }, { sparse: true }),
  ]);
  return db;
}

export function getDb(): Promise<Db> {
  if (!globalForMongo.__loomaMongo) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error(
        "MONGODB_URI is not set. Copy .env.example to .env.local and add your MongoDB connection string.",
      );
    }
    const client = new MongoClient(uri, { appName: "looma", maxPoolSize: 5 });
    const db = init(client);
    globalForMongo.__loomaMongo = { client, db };
    // If the first connection fails, allow a retry on the next request.
    db.catch(() => {
      globalForMongo.__loomaMongo = undefined;
    });
  }
  return globalForMongo.__loomaMongo.db;
}

/** Test helper: use an explicit client (e.g. mongodb-memory-server). */
export function __setTestDb(client: MongoClient, dbName: string) {
  globalForMongo.__loomaMongo = { client, db: init(client, dbName) };
}
