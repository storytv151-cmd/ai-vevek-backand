import { GEMINI_AI_PROVIDER } from "../server";
// const pdf = require("pdf-parse");
import pdf from "pdf-parse";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.js";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { parse as csvParse } from "csv-parse/sync";
import mime from "mime-types";
import axios from "axios";
import {
  extractTextFromImageBuffer,
  summarizeChunkWithModel,
} from "./chat.utility";

export async function generateEmbedding(content) {
  const response = await GEMINI_AI_PROVIDER.models.embedContent({
    model: "gemini-embedding-001",
    contents: content,
  });

  return response.embeddings.map((emb) => emb.values);
}

export function calculateCosineSimilarity(vecA, vecB) {
  const dotProduct = vecA.reduce((sum, a, idx) => sum + a * vecB[idx], 0);
  const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  if (magnitudeA === 0 || magnitudeB === 0) return 0;
  return dotProduct / (magnitudeA * magnitudeB);
}

// export async function fileToText(fileUrl: string) {
//   const response = await fetch(fileUrl);
//   const buffer = await response.arrayBuffer();

//   const data = await pdf(Buffer.from(buffer));
//   return data.text;
// }
export async function fileToText(fileUrl: string) {
  // const parser = new PDFParse({ url: fileUrl });

  // const result = await parser.getText();
  const res = await fetch(fileUrl);
  const arrayBuffer = await res.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer), isEvalSupported: false })
    .promise;

  let text = "";
  let data = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((x: any) => x.str).join(" ");
    data.push(strings);
  }
  console.log("Extracted PDF text data:", data.length);

  return data;
}

export function chunkText(text: string, chunkSize = 2000, overlap = 200) {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const chunk = text.slice(start, end).trim();
    if (chunk.length) chunks.push(chunk);
    start = Math.max(0, end - overlap);
  }
  return chunks;
}

export const doFormateForVectorDB = async (chunksText: string[]) => {
  const BATCH = 100;
  const embeddings: number[][] = [];
  for (let i = 0; i < chunksText.length; i += BATCH) {
    const batch = chunksText.slice(i, i + BATCH);
    const emb = await generateEmbedding(batch);
    embeddings.push(...emb);
  }

  const chunks = chunksText.map((t, idx) => ({
    text: t,
    embedding: embeddings[idx],
    order: idx,
  }));

  return chunks;
};

// Long documents become several chunks (one embedding each) instead of one oversized string.
const toChunks = (text: string) =>
  groupLinesIntoChunks(
    String(text || "").split(/\r?\n/).filter((l) => l.trim() !== ""),
    2000,
    80
  );

export const extractTextFromMultiMedia = async (fileUrl: string) => {
  const response = await axios.get(fileUrl, {
    responseType: "arraybuffer",
    timeout: 60000,
    maxContentLength: 25 * 1024 * 1024,
  });

  const buffer = Buffer.from(response.data);

  const path = fileUrl.split(/[?#]/)[0];
  let mimetype: string = String(mime.lookup(path) || "");
  let ext = "." + (path.split(".").pop() || "").toLowerCase();

  // ---- Images (jpg, png, etc.) → use Gemini Vision ----
  if (mimetype.startsWith("image/")) {
    return await extractTextFromImageBuffer(buffer, mimetype);
  }

  // ---- PDF ----
  if (mimetype === "application/pdf" || ext === ".pdf") {
    const data = await fileToText(fileUrl);
    return data;
  }

  // ---- Word: .docx ----
  if (
    mimetype ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext === ".docx"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return toChunks(result.value || "");
  }

  // ---- PowerPoint: .pptx ----
  if (
    mimetype ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
    ext === ".pptx"
  ) {
    // TODO: use a PPTX text extraction library here.
    // Placeholder implementation:
    // - You can use a library like `pptx2json` or `pptx-parser`
    //   and collect all slide titles, text boxes, and notes.
    // For now:
    console.warn("PPTX extraction not fully implemented yet.");
    return "";
  }

  if (
    mimetype === "text/csv" ||
    mimetype === "application/csv" ||
    ext === ".csv"
  ) {
    const records = csvParse(buffer.toString("utf8"), {
      columns: true,
      skip_empty_lines: true,
    });

    // 1) Row → readable single line
    const lines = records.map((row: Record<string, any>) =>
      Object.entries(row)
        .map(([key, value]) => `${key}: ${value}`)
        .join(", ")
    );

    // 2) Combine lines into bigger chunks
    const chunks = groupLinesIntoChunks(lines, 5000, 200);

    // Each chunk is embedded on its own (summarising them all in one prompt truncated big files).
    return chunks;
  }

  // ---- Excel (.xlsx, .xls) ----
  if (
    mimetype ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mimetype === "application/vnd.ms-excel" ||
    ext === ".xlsx" ||
    ext === ".xls"
  ) {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const allText: string[] = [];

    workbook.SheetNames.forEach((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const json = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
        defval: "",
      });

      const lines = json.map((row) =>
        Object.entries(row)
          .map(([key, value]) => `${key}: ${value}`)
          .join(", ")
      );

      allText.push(`Sheet: ${sheetName}\n${lines.join("\n")}`);
    });

    return toChunks(allText.join("\n\n"));
  }

  // ---- Plain text / unknown but texty ----
  if (mimetype.startsWith("text/") || ext === ".txt") {
    return toChunks(buffer.toString("utf8"));
  }

  throw new Error(`Unsupported file type: ${ext}`);
};

export function groupLinesIntoChunks(
  lines: string[],
  maxCharsPerChunk = 800, // safe for embeddings
  maxLinesPerChunk = 20 // up to 20 CSV rows per chunk
): string[] {
  const chunks: string[] = [];
  let currentLines: string[] = [];
  let currentLength = 0;

  for (const line of lines) {
    const lineLen = line.length + 1; // +1 for newline

    const wouldExceedChars = currentLength + lineLen > maxCharsPerChunk;
    const wouldExceedLines = currentLines.length >= maxLinesPerChunk;

    if ((wouldExceedChars || wouldExceedLines) && currentLines.length > 0) {
      // flush current chunk
      chunks.push(currentLines.join("\n"));
      currentLines = [];
      currentLength = 0;
    }

    currentLines.push(line);
    currentLength += lineLen;
  }

  // flush remaining lines
  if (currentLines.length > 0) {
    chunks.push(currentLines.join("\n"));
  }

  return chunks;
}
