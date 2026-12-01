"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteChunksByPdfUrl = exports.deleteChunksBySessionId = exports.deleteChunksByProject = exports.findAllChunksByProject = exports.searchChunksByProject = exports.createChunk = void 0;
const connectToDB_1 = require("../utility/connectToDB");
function toPgVector(embedding) {
    return `[${embedding.join(",")}]`;
}
const createChunk = async ({ projectId, sessionId = null, pdfUrl = null, content, embedding, }) => {
    try {
        console.log(embedding, "====================");
        const vector = toPgVector(embedding);
        const { rows } = await connectToDB_1.pool.query(`
      INSERT INTO chunks (projectId, sessionId, pdfUrl, content, embedding)
      VALUES ($1, $2, $3, $4, $5::vector)
      RETURNING *
      `, [projectId, sessionId, pdfUrl, content, vector]);
        // console.log(typeof vector, vector.startsWith("["), vector.endsWith("]"));
        return rows[0];
    }
    catch (error) {
        console.log("Error while creating chunk", error);
        throw error;
    }
};
exports.createChunk = createChunk;
const searchChunksByProject = async ({ projectId, embedding, limit = 5, minSimilarity = 0.6, // optional
 }) => {
    try {
        const vector = toPgVector(embedding);
        const { rows } = await connectToDB_1.pool.query(`
      SELECT content,
             1 - (embedding <=> $2::vector) AS score
      FROM chunks
      WHERE projectId = $1
        AND (1 - (embedding <=> $2::vector)) >= $3
      ORDER BY embedding <=> $2::vector
      LIMIT $4
      `, [projectId, vector, minSimilarity, limit]);
        return rows;
    }
    catch (error) {
        console.error("Error while searching chunks by project", error);
        throw error;
    }
};
exports.searchChunksByProject = searchChunksByProject;
const findAllChunksByProject = async ({ projectId, page = 1, limit = 20, }) => {
    try {
        const offset = (page - 1) * limit;
        const { rows } = await connectToDB_1.pool.query(`
      SELECT *
      FROM chunks
      WHERE projectId = $1
      ORDER BY id DESC
      LIMIT $2 OFFSET $3
      `, [projectId, limit, offset]);
        return rows;
    }
    catch (error) {
        console.log("Error while fetching chunks by project", error);
        throw error;
    }
};
exports.findAllChunksByProject = findAllChunksByProject;
const deleteChunksByProject = async ({ projectId, }) => {
    try {
        const { rowCount } = await connectToDB_1.pool.query(`
      DELETE FROM chunks
      WHERE projectId = $1
      `, [projectId]);
        return rowCount;
    }
    catch (error) {
        console.log("Error while deleting project chunks", error);
        throw error;
    }
};
exports.deleteChunksByProject = deleteChunksByProject;
const deleteChunksBySessionId = async ({ sessionId, }) => {
    try {
        const { rowCount } = await connectToDB_1.pool.query(`
      DELETE FROM chunks
      WHERE sessionId = $1
      `, [sessionId]);
        return rowCount;
    }
    catch (error) {
        console.log("Error while deleting project chunks", error);
        throw error;
    }
};
exports.deleteChunksBySessionId = deleteChunksBySessionId;
const deleteChunksByPdfUrl = async ({ pdfUrl }) => {
    try {
        const { rowCount } = await connectToDB_1.pool.query(`
      DELETE FROM chunks
      WHERE pdfUrl = $1
      `, [pdfUrl]);
        return rowCount;
    }
    catch (error) {
        console.log("Error while deleting project chunks", error);
        throw error;
    }
};
exports.deleteChunksByPdfUrl = deleteChunksByPdfUrl;
//# sourceMappingURL=PG.service.js.map