import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { isS3Configured, uploadToS3 } from "@/lib/s3";

const ALLOWED_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".pdf",
  ".jfif",
  ".heic",
  ".heif",
  ".bmp",
  ".tiff",
  ".svg",
  ".doc",
  ".docx",
]);

const MAX_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".jfif": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".bmp": "image/bmp",
  ".tiff": "image/tiff",
  ".svg": "image/svg+xml",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded. Please select a file." }, { status: 400 });
    }

    if (file.size > MAX_SIZE_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return NextResponse.json({ error: `File size (${mb} MB) exceeds the 25 MB limit.` }, { status: 400 });
    }

    let ext = path.extname(file.name).toLowerCase();
    if (!ext || ext === ".") {
      const type = (file.type || "").toLowerCase();
      if (type.includes("jpeg") || type.includes("jpg")) ext = ".jpg";
      else if (type.includes("png")) ext = ".png";
      else if (type.includes("webp")) ext = ".webp";
      else if (type.includes("pdf")) ext = ".pdf";
      else if (type.includes("heic")) ext = ".heic";
      else if (type.includes("bmp")) ext = ".bmp";
      else if (type.includes("word") || type.includes("msword")) ext = ".docx";
      else ext = ".png";
    }

    const isImageOrDoc =
      ALLOWED_EXT.has(ext) ||
      (file.type && (file.type.startsWith("image/") || file.type === "application/pdf"));

    if (!isImageOrDoc) {
      return NextResponse.json(
        { error: `File format '${ext || file.type}' is not supported. Please upload JPG, PNG, WEBP, or PDF.` },
        { status: 400 }
      );
    }

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const mime = MIME_BY_EXT[ext] || file.type || "application/octet-stream";

    // 1. If AWS S3 credentials are configured, upload to S3 bucket
    if (isS3Configured()) {
      try {
        const s3Url = await uploadToS3(buffer, filename, mime);
        return NextResponse.json({ url: s3Url, filename, storage: "s3" });
      } catch (s3Err) {
        console.error("AWS S3 upload error, falling back:", s3Err);
      }
    }

    // 2. On serverless/read-only filesystems (e.g. Vercel), return an inline data URL safely
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      return NextResponse.json({
        url: `data:${mime};base64,${buffer.toString("base64")}`,
        filename,
      });
    }

    // 3. Local disk fallback
    try {
      const uploadDir = path.join(process.cwd(), "public", "uploads");
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      fs.writeFileSync(path.join(uploadDir, filename), buffer);
      return NextResponse.json({ url: `/uploads/${filename}`, filename, storage: "local" });
    } catch {
      return NextResponse.json({
        url: `data:${mime};base64,${buffer.toString("base64")}`,
        filename,
      });
    }
  } catch (err: any) {
    console.error("Upload route error:", err);
    return NextResponse.json({ error: err?.message || "Upload failed." }, { status: 500 });
  }
}
