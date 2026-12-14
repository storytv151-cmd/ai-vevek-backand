import fs from "fs/promises";
import os from "os";
import path from "path";
import { S3 } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

// Storage of source photos and finished videos. Same bucket and env vars as the rest of the app
// (S3_END_POINT, AWS_REGION, AWS_ACCESS_KEY_DO, AWS_SECRET_KEY_DO, AWS_BUCKET_NAME, BASE_URL).
// Without those keys, and never in production, files go to a temp folder so the pipeline runs locally.

export interface GenerationStorage {
  name: "s3" | "local";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  // The URL the app loads the file from.
  publicUrl(key: string): string;
  // What the video provider is given as the source image: a URL it can fetch, or a data URI.
  imageInputForProvider(key: string, contentType: string): Promise<string>;
}

const hasS3Config = () =>
  Boolean(
    process.env.AWS_BUCKET_NAME &&
      process.env.AWS_ACCESS_KEY_DO &&
      process.env.AWS_SECRET_KEY_DO &&
      process.env.S3_END_POINT &&
      process.env.BASE_URL
  );

const baseUrl = () => (process.env.BASE_URL || "").replace(/\/+$/, "");

const s3Storage: GenerationStorage = {
  name: "s3",
  async put(key, body, contentType) {
    const s3 = new S3({
      endpoint: process.env.S3_END_POINT,
      region: process.env.AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_DO,
        secretAccessKey: process.env.AWS_SECRET_KEY_DO,
      },
    });
    await new Upload({
      client: s3,
      params: {
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: key,
        Body: body,
        ACL: "public-read",
        ContentType: contentType,
      },
    }).done();
  },
  publicUrl: (key) => `${baseUrl()}/${key}`,
  imageInputForProvider: async (key) => `${baseUrl()}/${key}`,
};

export const LOCAL_STORAGE_DIR = path.join(os.tmpdir(), "video-generations-local");
export const LOCAL_STORAGE_ROUTE = "/v1/generations/_local";

const localPath = (key: string) => {
  const resolved = path.resolve(LOCAL_STORAGE_DIR, key);
  if (!resolved.startsWith(LOCAL_STORAGE_DIR + path.sep)) throw new Error("Invalid storage key");
  return resolved;
};

const localStorage: GenerationStorage = {
  name: "local",
  async put(key, body) {
    const file = localPath(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  },
  publicUrl: (key) =>
    `${(process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/+$/, "")}${LOCAL_STORAGE_ROUTE}/${key}`,
  // The provider cannot reach localhost, so the photo travels inline.
  async imageInputForProvider(key, contentType) {
    const data = await fs.readFile(localPath(key));
    return `data:${contentType};base64,${data.toString("base64")}`;
  },
};

export const readLocalObject = (key: string) => fs.readFile(localPath(key));

let warned = false;
export const getGenerationStorage = (): GenerationStorage => {
  if (hasS3Config()) return s3Storage;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Storage is not configured (AWS_BUCKET_NAME, AWS_ACCESS_KEY_DO, AWS_SECRET_KEY_DO, S3_END_POINT, BASE_URL)");
  }
  if (!warned) {
    warned = true;
    console.warn(`[video-gen] LOCAL STORAGE in use (${LOCAL_STORAGE_DIR}): storage env vars are missing. Not for production.`);
  }
  return localStorage;
};
