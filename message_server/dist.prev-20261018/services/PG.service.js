"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteChunksByPdfUrl = exports.deleteChunksBySessionId = exports.deleteChunksBySessionIds = exports.deleteChunksByProject = exports.findAllChunksByProject = exports.searchChunksByProject = exports.createChunk = void 0;
const connectToDB_1 = require("../utility/connectToDB");
function toPgVector(embedding) {
    return `[${embedding.join(",")}]`;
}
const createChunk = async ({ projectId, sessionId = null, pdfUrl = null, content, embedding, }) => {
    try {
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
// Scoped to one project: the same session must not lose its chunks in other projects.
const deleteChunksBySessionIds = async ({ sessionIds, projectIds, }) => {
    if (!sessionIds.length || !projectIds.length)
        return 0;
    const { rowCount } = await connectToDB_1.pool.query(`DELETE FROM chunks WHERE sessionId = ANY($1::text[]) AND projectId = ANY($2::text[])`, [sessionIds, projectIds]);
    return rowCount;
};
exports.deleteChunksBySessionIds = deleteChunksBySessionIds;
const deleteChunksBySessionId = async ({ sessionId, projectId, }) => {
    try {
        const { rowCount } = await connectToDB_1.pool.query(`
      DELETE FROM chunks
      WHERE sessionId = $1 AND projectId = $2
      `, [sessionId, projectId]);
        return rowCount;
    }
    catch (error) {
        console.log("Error while deleting project chunks", error);
        throw error;
    }
};
exports.deleteChunksBySessionId = deleteChunksBySessionId;
// Chunks store the absolute URL (BASE_URL/path) while the project keeps the relative path: match both,
// and only inside the given project.
const deleteChunksByPdfUrl = async ({ pdfUrl, projectId }) => {
    try {
        const base = (process.env.BASE_URL || "").replace(/\/+$/, "");
        const relative = base && pdfUrl.startsWith(base + "/") ? pdfUrl.slice(base.length + 1) : pdfUrl;
        const absolute = base ? `${base}/${relative.replace(/^\/+/, "")}` : pdfUrl;
        const { rowCount } = await connectToDB_1.pool.query(`
      DELETE FROM chunks
      WHERE projectId = $2 AND (pdfUrl = $1 OR pdfUrl = $3)
      `, [relative, projectId, absolute]);
        return rowCount;
    }
    catch (error) {
        console.log("Error while deleting project chunks", error);
        throw error;
    }
};
exports.deleteChunksByPdfUrl = deleteChunksByPdfUrl;
//# sourceMappingURL=PG.service.js.map