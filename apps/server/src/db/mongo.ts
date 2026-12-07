import { MongoClient, type Db, type MongoClientOptions } from "mongodb";

export interface MongoConnection {
  client: MongoClient;
  db: Db;
}

export async function connectMongo(
  uri: string,
  dbName?: string,
  options?: MongoClientOptions,
): Promise<MongoConnection> {
  const client = new MongoClient(uri, options);
  await client.connect();
  const db = dbName ? client.db(dbName) : client.db();
  return { client, db };
}
