import { S3Client } from "@aws-sdk/client-s3";
import multer from "multer";
import multerS3 from "multer-s3";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Check if S3-compatible storage is configured
const useCloudStorage = !!(
  process.env.S3_ENDPOINT &&
  process.env.S3_ACCESS_KEY_ID &&
  process.env.S3_SECRET_ACCESS_KEY &&
  process.env.S3_BUCKET_NAME
);

let s3Client: S3Client | null = null;

if (useCloudStorage) {
  s3Client = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || "auto",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
    // Force path-style for Cloudflare R2 compatibility
    forcePathStyle: false,
  });
}

// Define types for S3 file
interface S3File extends Express.Multer.File {
  location: string;
  key: string;
  bucket: string;
}

// Configure storage based on environment
export const getStorageConfig = () => {
  if (useCloudStorage && s3Client) {
    console.log("Using cloud storage (S3-compatible)");
    
    return multerS3({
      s3: s3Client,
      bucket: process.env.S3_BUCKET_NAME!,
      contentType: multerS3.AUTO_CONTENT_TYPE,
      key: (_req: any, file: Express.Multer.File, cb: any) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
        const filename = "property-" + uniqueSuffix + path.extname(file.originalname);
        cb(null, `properties/${filename}`);
      },
    });
  } else {
    console.log("Using local disk storage (development mode)");
    
    // Ensure upload directory exists
    const uploadDir = path.join(__dirname, "../client/public/uploads/properties");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    return multer.diskStorage({
      destination: (_req: any, _file: any, cb: any) => {
        cb(null, uploadDir);
      },
      filename: (_req: any, file: Express.Multer.File, cb: any) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
        cb(null, "property-" + uniqueSuffix + path.extname(file.originalname));
      },
    });
  }
};

// Get the public URL for an uploaded file
export const getFileUrl = (file: Express.Multer.File | S3File): string => {
  if (useCloudStorage && 'location' in file) {
    // For S3-compatible storage (Cloudflare R2), use the location URL
    // If location is not provided by multer-s3, construct it manually
    const s3File = file as S3File;
    if (s3File.location) {
      return s3File.location;
    }
    // Fallback: construct URL manually for Cloudflare R2
    const publicUrl = process.env.S3_PUBLIC_URL;
    const key = s3File.key;
    if (publicUrl && key) {
      return `${publicUrl}/${key}`;
    }
    throw new Error("Unable to generate S3 file URL");
  } else {
    // For local storage, use relative path
    return `/uploads/properties/${file.filename}`;
  }
};

export const isUsingCloudStorage = useCloudStorage;
