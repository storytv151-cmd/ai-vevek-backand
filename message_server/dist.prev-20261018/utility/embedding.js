"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractTextFromMultiMedia = exports.doFormateForVectorDB = void 0;
exports.generateEmbedding = generateEmbedding;
exports.calculateCosineSimilarity = calculateCosineSimilarity;
exports.fileToText = fileToText;
exports.chunkText = chunkText;
exports.groupLinesIntoChunks = groupLinesIntoChunks;
const server_1 = require("../server");
const pdfjsLib = __importStar(require("pdfjs-dist/legacy/build/pdf.js"));
const mammoth_1 = __importDefault(require("mammoth"));
const XLSX = __importStar(require("xlsx"));
const sync_1 = require("csv-parse/sync");
const mime_types_1 = __importDefault(require("mime-types"));
const axios_1 = __importDefault(require("axios"));
const chat_utility_1 = require("./chat.utility");
async function generateEmbedding(content) {
    const response = await server_1.GEMINI_AI_PROVIDER.models.embedContent({
        model: "gemini-embedding-001",
        contents: content,
    });
    return response.embeddings.map((emb) => emb.values);
}
function calculateCosineSimilarity(vecA, vecB) {
    const dotProduct = vecA.reduce((sum, a, idx) => sum + a * vecB[idx], 0);
    const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
    const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
    if (magnitudeA === 0 || magnitudeB === 0)
        return 0;
    return dotProduct / (magnitudeA * magnitudeB);
}
// export async function fileToText(fileUrl: string) {
//   const response = await fetch(fileUrl);
//   const buffer = await response.arrayBuffer();
//   const data = await pdf(Buffer.from(buffer));
//   return data.text;
// }
async function fileToText(fileUrl) {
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
        const strings = content.items.map((x) => x.str).join(" ");
        data.push(strings);
    }
    console.log("Extracted PDF text data:", data.length);
    return data;
}
function chunkText(text, chunkSize = 2000, overlap = 200) {
    const chunks = [];
    let start = 0;
    while (start < text.length) {
        const end = Math.min(start + chunkSize, text.length);
        const chunk = text.slice(start, end).trim();
        if (chunk.length)
            chunks.push(chunk);
        start = Math.max(0, end - overlap);
    }
    return chunks;
}
const doFormateForVectorDB = async (chunksText) => {
    const BATCH = 100;
    const embeddings = [];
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
exports.doFormateForVectorDB = doFormateForVectorDB;
// Long documents become several chunks (one embedding each) instead of one oversized string.
const toChunks = (text) => groupLinesIntoChunks(String(text || "").split(/\r?\n/).filter((l) => l.trim() !== ""), 2000, 80);
const extractTextFromMultiMedia = async (fileUrl) => {
    const response = await axios_1.default.get(fileUrl, {
        responseType: "arraybuffer",
        timeout: 60000,
        maxContentLength: 25 * 1024 * 1024,
    });
    const buffer = Buffer.from(response.data);
    const path = fileUrl.split(/[?#]/)[0];
    let mimetype = String(mime_types_1.default.lookup(path) || "");
    let ext = "." + (path.split(".").pop() || "").toLowerCase();
    // ---- Images (jpg, png, etc.) → use Gemini Vision ----
    if (mimetype.startsWith("image/")) {
        return await (0, chat_utility_1.extractTextFromImageBuffer)(buffer, mimetype);
    }
    // ---- PDF ----
    if (mimetype === "application/pdf" || ext === ".pdf") {
        const data = await fileToText(fileUrl);
        return data;
    }
    // ---- Word: .docx ----
    if (mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        ext === ".docx") {
        const result = await mammoth_1.default.extractRawText({ buffer });
        return toChunks(result.value || "");
    }
    // ---- PowerPoint: .pptx ----
    if (mimetype ===
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
        ext === ".pptx") {
        // TODO: use a PPTX text extraction library here.
        // Placeholder implementation:
        // - You can use a library like `pptx2json` or `pptx-parser`
        //   and collect all slide titles, text boxes, and notes.
        // For now:
        console.warn("PPTX extraction not fully implemented yet.");
        return "";
    }
    if (mimetype === "text/csv" ||
        mimetype === "application/csv" ||
        ext === ".csv") {
        const records = (0, sync_1.parse)(buffer.toString("utf8"), {
            columns: true,
            skip_empty_lines: true,
        });
        // 1) Row → readable single line
        const lines = records.map((row) => Object.entries(row)
            .map(([key, value]) => `${key}: ${value}`)
            .join(", "));
        // 2) Combine lines into bigger chunks
        const chunks = groupLinesIntoChunks(lines, 5000, 200);
        // Each chunk is embedded on its own (summarising them all in one prompt truncated big files).
        return chunks;
    }
    // ---- Excel (.xlsx, .xls) ----
    if (mimetype ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        mimetype === "application/vnd.ms-excel" ||
        ext === ".xlsx" ||
        ext === ".xls") {
        const workbook = XLSX.read(buffer, { type: "buffer" });
        const allText = [];
        workbook.SheetNames.forEach((sheetName) => {
            const sheet = workbook.Sheets[sheetName];
            const json = XLSX.utils.sheet_to_json(sheet, {
                defval: "",
            });
            const lines = json.map((row) => Object.entries(row)
                .map(([key, value]) => `${key}: ${value}`)
                .join(", "));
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
exports.extractTextFromMultiMedia = extractTextFromMultiMedia;
function groupLinesIntoChunks(lines, maxCharsPerChunk = 800, // safe for embeddings
maxLinesPerChunk = 20 // up to 20 CSV rows per chunk
) {
    const chunks = [];
    let currentLines = [];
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
//# sourceMappingURL=embedding.js.map