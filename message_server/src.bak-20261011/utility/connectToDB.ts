import mongoose from "mongoose";
import { Pool } from "pg";

export const connectToDB = async () => {
  try {
    await mongoose.connect(process.env.DB_URL);
    await connectPGdb();
    console.log("--Connected to DB--");
  } catch (error) {
    console.log(error);
    process.exit(1);
  }
};

export const pool = new Pool({
  host: "localhost",
  port: 5432,
  user: "postgres",
  password: "admin123",
  database: "ragdb",
});
const connectPGdb = async () => {
  await pool.query(`CREATE EXTENSION IF NOT EXISTS vector`);
  await pool.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

  // await pool.query(`DROP TABLE chunks`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS chunks (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      sessionId TEXT,
      pdfUrl TEXT,
      projectId TEXT,
      content TEXT,
      embedding VECTOR(3072)
      );
      `);
  // embedding VECTOR(1536)

  console.log("✅ PG initialized");
};
