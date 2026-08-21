import path from "path";
import fs from "fs";
import multer from "multer";
import type { Express, Request, Response, NextFunction } from "express";
import { authenticateToken } from "../middleware/auth";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const PRODUCTS_DIR = path.join(UPLOAD_ROOT, "products");

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"]);

function ensureDirs() {
  fs.mkdirSync(PRODUCTS_DIR, { recursive: true });
}

function looksLikeImage(file: Express.Multer.File): boolean {
  const mime = (file.mimetype || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  // iOS / Flutter often send gallery picks as application/octet-stream
  // with a real image extension (or no extension at all for temp files).
  if (mime === "application/octet-stream" || mime === "" || mime === "application/octet-stream") {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ALLOWED_EXT.has(ext)) return true;
    // Temp paths from image_picker sometimes have no extension — accept
    // octet-stream and let us rename to .jpg below.
    if (!ext) return true;
  }
  return false;
}

const disk = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDirs();
    cb(null, PRODUCTS_DIR);
  },
  filename: (_req, file, cb) => {
    let ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      // Prefer mime-derived extension when the client sent a vague name.
      const mime = (file.mimetype || "").toLowerCase();
      if (mime.includes("png")) ext = ".png";
      else if (mime.includes("webp")) ext = ".webp";
      else if (mime.includes("gif")) ext = ".gif";
      else if (mime.includes("heic") || mime.includes("heif")) ext = ".heic";
      else ext = ".jpg";
    }
    const name = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage: disk,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB — phone cameras are big
  fileFilter: (_req, file, cb) => {
    if (!looksLikeImage(file as Express.Multer.File)) {
      cb(
        new Error(
          `Only image files are allowed (got ${file.mimetype || "unknown"} / ${file.originalname || "unnamed"})`,
        ),
      );
      return;
    }
    cb(null, true);
  },
});

/**
 * POST /api/uploads/product-image
 * multipart field name: "image"
 * → { url, filename, size, mimeType }
 */
export function registerUploadRoutes(app: Express) {
  ensureDirs();

  app.post(
    "/api/uploads/product-image",
    authenticateToken,
    (req: Request, res: Response, next: NextFunction) => {
      upload.single("image")(req, res, (err: unknown) => {
        if (err) {
          const e = err as { code?: string; message?: string };
          console.error("[upload] rejected:", e.code || e.message, {
            // Log enough to debug iOS mime surprises without dumping the body.
          });
          const message =
            e.code === "LIMIT_FILE_SIZE"
              ? "Image too large (max 8 MB)"
              : e.message || "Upload failed";
          return res.status(400).json({ message });
        }
        next();
      });
    },
    (req: Request, res: Response) => {
      const file = (req as Request & { file?: Express.Multer.File }).file;
      if (!file) {
        return res.status(400).json({
          message: 'No image file received (field name must be "image")',
        });
      }

      const host =
        (req.headers["x-forwarded-host"] as string) ||
        req.get("host") ||
        "backshasha.kurasika.tech";
      const url =
        "https://" +
        host.replace(/:\d+$/, "") +
        "/uploads/products/" +
        file.filename;

      console.log(
        "[upload] ok",
        file.filename,
        file.mimetype,
        file.size,
        "orig=",
        file.originalname,
      );

      return res.status(201).json({
        url,
        filename: file.filename,
        size: file.size,
        mimeType: file.mimetype,
      });
    },
  );
}

export { UPLOAD_ROOT, PRODUCTS_DIR };
