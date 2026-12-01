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
        await connectPGdb();
        console.log("--Connected to DB--");
    }
    catch (error) {
        console.log(error);
        process.exit(1);
    }
};
exports.connectToDB = connectToDB;
exports.pool = new pg_1.Pool({
    host: "localhost",
    port: 5432,
    user: "postgres",
    password: "admin123",
    database: "ragdb",
});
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