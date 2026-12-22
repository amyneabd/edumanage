import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const uploadsDir = path.join(__dirname, "..", "..", "uploads");

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const upload = multer({
  storage: multer.memoryStorage(),
  // Browsers send file names as UTF-8; the default (latin1) garbles accents.
  defParamCharset: "utf8",
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) cb(null, true);
    else cb(new Error("Unsupported file type. Only PDF and image files are allowed."));
  },
});

// Extension per accepted type for message/comment attachments. The stored name
// uses this instead of the sender's own extension, so a pupil can't upload
// e.g. an .html file labelled as an image and have it served as a page.
export const MESSAGE_MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".aac",
  "audio/mpeg": ".mp3",
  "audio/wav": ".wav",
};

const messageUpload = multer({
  storage: multer.memoryStorage(),
  // Browsers send file names as UTF-8; the default (latin1) garbles accents.
  defParamCharset: "utf8",
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype in MESSAGE_MIME_EXTENSIONS) cb(null, true);
    else cb(new Error("UNSUPPORTED_TYPE"));
  },
}).single("file");

/** Accepts one optional attachment (PDF, image or audio) and answers 400 in French when it is refused. */
export function uploadAttachment(req: Request, res: Response, next: NextFunction) {
  messageUpload(req, res, (err: unknown) => {
    if (!err) return next();
    const tooLarge = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
    res.status(400).json({
      error: tooLarge
        ? "Le fichier dépasse la taille maximale de 15 Mo."
        : "Type de fichier non pris en charge. Envoyez un PDF, une image ou un enregistrement audio.",
    });
  });
}
