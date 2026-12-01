"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = exports.connectToDB = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const pg_1 = require("pg");
const connectToDB = async () => {
    try {
        await mongoose_1.default.connect(process.env.DB_URL);
        console.log("--Connected to DB--");
    }
    catch (error) {
        console.log(error);
        process.exit(1);
    }
    initPGWithRetry();
};
exports.connectToDB = connectToDB;
const initPGWithRetry = async () => {
    try {
        await connectPGdb();
    }
    catch (error) {
        console.log("Postgres setup failed, retrying in 60 s (project knowledge is unavailable meanwhile):", error?.message);
        setTimeout(initPGWithRetry, 60000).unref();
    }
};
// PG_* env vars override the old local defaults (move the password to .env and change it).
exports.pool = new pg_1.Pool({
    host: process.env.PG_HOST || "localhost",
    port: Number(process.env.PG_PORT) || 5432,
    user: process.env.PG_USER || "postgres",
    password: process.env.PG_PASSWORD, // no default: the old default password is public
    database: process.env.PG_DATABASE || "ragdb",
});
// An idle-client error (e.g. Postgres restart) is emitted on the pool; unhandled it would crash the process.
exports.pool.on("error", (err) => console.log("Postgres pool error:", err?.message));
mongoose_1.default.connection.on("error", (err) => console.log("MongoDB connection error:", err?.message));
const connectPGdb = async () => {
    await exports.pool.query(`CREATE EXTENSION IF NOT EXISTS vector`);
    await exports.pool.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    // await pool.query(`DROP TABLE chunks`);
    await exports.pool.query(`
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
//# sourceMappingURL=connectToDB.js.map