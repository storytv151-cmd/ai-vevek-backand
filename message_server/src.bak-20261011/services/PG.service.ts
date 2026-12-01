import { pool } from "../utility/connectToDB";
import { APIError } from "../errors/apiError";
import { StatusCodes } from "http-status-codes";

export interface IChunk {
  id?: string;
  content: string;
  embedding: number[];
  created_at?: Date;
}

function toPgVector(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

export const createChunk = async ({
  projectId,
  sessionId = null,
  pdfUrl = null,
  content,
  embedding,
}: {
  projectId: string;
  sessionId: string;
  pdfUrl: string;
  content: string;
  embedding: number[];
}) => {
  try {
    console.log(embedding, "====================");

    const vector = toPgVector(embedding);

    const { rows } = await pool.query(
      `
      INSERT INTO chunks (projectId, sessionId, pdfUrl, content, embedding)
      VALUES ($1, $2, $3, $4, $5::vector)
      RETURNING *
      `,
      [projectId, sessionId, pdfUrl, content, vector]
    );
    // console.log(typeof vector, vector.startsWith("["), vector.endsWith("]"));

    return rows[0];
  } catch (error: any) {
    console.log("Error while creating chunk", error);
    throw error;
  }
};

export const searchChunksByProject = async ({
  projectId,
  embedding,
  limit = 5,
  minSimilarity = 0.6, // optional
}: {
  projectId: string;
  embedding: number[];
  limit?: number;
  minSimilarity?: number;
}) => {
  try {
    const vector = toPgVector(embedding);

    const { rows } = await pool.query(
      `
      SELECT content,
             1 - (embedding <=> $2::vector) AS score
      FROM chunks
      WHERE projectId = $1
        AND (1 - (embedding <=> $2::vector)) >= $3
      ORDER BY embedding <=> $2::vector
      LIMIT $4
      `,
      [projectId, vector, minSimilarity, limit]
    );

    return rows;
  } catch (error) {
    console.error("Error while searching chunks by project", error);
    throw error;
  }
};

export const findAllChunksByProject = async ({
  projectId,
  page = 1,
  limit = 20,
}: {
  projectId: string;
  page?: number;
  limit?: number;
}) => {
  try {
    const offset = (page - 1) * limit;

    const { rows } = await pool.query(
      `
      SELECT *
      FROM chunks
      WHERE projectId = $1
      ORDER BY id DESC
      LIMIT $2 OFFSET $3
      `,
      [projectId, limit, offset]
    );

    return rows;
  } catch (error: any) {
    console.log("Error while fetching chunks by project", error);
    throw error;
  }
};

export const deleteChunksByProject = async ({
  projectId,
}: {
  projectId: string;
}) => {
  try {
    const { rowCount } = await pool.query(
      `
      DELETE FROM chunks
      WHERE projectId = $1
      `,
      [projectId]
    );

    return rowCount;
  } catch (error: any) {
    console.log("Error while deleting project chunks", error);
    throw error;
  }
};

export const deleteChunksBySessionId = async ({
  sessionId,
}: {
  sessionId: string;
}) => {
  try {
    const { rowCount } = await pool.query(
      `
      DELETE FROM chunks
      WHERE sessionId = $1
      `,
      [sessionId]
    );

    return rowCount;
  } catch (error: any) {
    console.log("Error while deleting project chunks", error);
    throw error;
  }
};

export const deleteChunksByPdfUrl = async ({ pdfUrl }: { pdfUrl: string }) => {
  try {
    const { rowCount } = await pool.query(
      `
      DELETE FROM chunks
      WHERE pdfUrl = $1
      `,
      [pdfUrl]
    );

    return rowCount;
  } catch (error: any) {
    console.log("Error while deleting project chunks", error);
    throw error;
  }
};
