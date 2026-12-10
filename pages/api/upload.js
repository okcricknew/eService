import { randomUUID } from "crypto";
import { adminDb, adminStorage } from "../../lib/firebaseAdmin";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const SIGNED_URL_EXPIRY = 15 * 60 * 1000;

function safeFileName(name) {
  return String(name || "document.pdf")
    .split(/[\\/]/)
    .pop()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120) || "document.pdf";
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendError(res, 405, "Method not allowed.");
  }

  try {
    const { action } = req.body || {};

    const bucket = adminStorage.bucket();

    if (!bucket.name) {
      throw new Error(
        "Firebase Storage bucket is not configured."
      );
    }

    // STEP 1: Generate a temporary direct-upload URL.
    if (action === "create-upload") {
      const { title, fileName, fileSize, contentType } =
        req.body || {};

      if (!title || !String(title).trim()) {
        return sendError(
          res,
          400,
          "Document title is required."
        );
      }

      if (!fileName || !String(fileName).toLowerCase().endsWith(".pdf")) {
        return sendError(
          res,
          400,
          "Please select a valid PDF file."
        );
      }

      const size = Number(fileSize);

      if (
        !Number.isFinite(size) ||
        size <= 0 ||
        size > MAX_FILE_SIZE
      ) {
        return sendError(
          res,
          413,
          "PDF size must be 20 MB or less."
        );
      }

      if (
        contentType &&
        contentType !== "application/pdf"
      ) {
        return sendError(
          res,
          400,
          "Only PDF files are allowed."
        );
      }

      const documentId = randomUUID();
      const downloadToken = randomUUID();
      const originalName = safeFileName(fileName);

      const storagePath =
        `pdfs/${documentId}/${originalName}`;

      const file = bucket.file(storagePath);

      const [uploadURL] = await file.getSignedUrl({
        version: "v4",
        action: "write",
        expires: Date.now() + SIGNED_URL_EXPIRY,
        contentType: "application/pdf",
      });

      return res.status(200).json({
        success: true,
        uploadURL,
        documentId,
        storagePath,
        downloadToken,
        title: String(title).trim().slice(0, 200),
        fileName: originalName,
      });
    }

    // STEP 2: Verify uploaded file and save its Firestore record.
    if (action === "finalize-upload") {
      const {
        documentId,
        storagePath,
        downloadToken,
        title,
        fileName,
      } = req.body || {};

      if (
        !documentId ||
        !storagePath ||
        !downloadToken ||
        !title ||
        !fileName
      ) {
        return sendError(
          res,
          400,
          "Required upload details are missing."
        );
      }

      if (
        !storagePath.startsWith(`pdfs/${documentId}/`) ||
        storagePath.includes("..") ||
        storagePath.startsWith("/")
      ) {
        return sendError(
          res,
          400,
          "Invalid storage path."
        );
      }

      if (
        !/^[a-zA-Z0-9-]+$/.test(documentId) ||
        !/^[a-zA-Z0-9-]+$/.test(downloadToken)
      ) {
        return sendError(
          res,
          400,
          "Invalid upload identifiers."
        );
      }

      const file = bucket.file(storagePath);
      const [exists] = await file.exists();

      if (!exists) {
        return sendError(
          res,
          404,
          "Uploaded PDF was not found in Firebase Storage."
        );
      }

      const [metadata] = await file.getMetadata();
      const uploadedSize = Number(metadata.size || 0);

      if (
        uploadedSize <= 0 ||
        uploadedSize > MAX_FILE_SIZE
      ) {
        await file.delete().catch(() => {});

        return sendError(
          res,
          413,
          "Uploaded PDF must be 20 MB or less."
        );
      }

      if (
        metadata.contentType !== "application/pdf"
      ) {
        await file.delete().catch(() => {});

        return sendError(
          res,
          400,
          "Uploaded file is not a PDF."
        );
      }

      await file.setMetadata({
        contentType: "application/pdf",
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
        },
      });

      const downloadURL =
        `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
        `${encodeURIComponent(storagePath)}?alt=media&token=${downloadToken}`;

      const documentRef = adminDb
        .collection("documents")
        .doc(documentId);

      await documentRef.set({
        title: String(title).trim().slice(0, 200),
        fileName: safeFileName(fileName),
        storagePath,
        downloadURL,
        createdAt: new Date(),
      });

      return res.status(201).json({
        success: true,
        message: "PDF uploaded successfully.",
        document: {
          id: documentId,
          title: String(title).trim().slice(0, 200),
          fileName: safeFileName(fileName),
          storagePath,
          downloadURL,
        },
      });
    }

    return sendError(
      res,
      400,
      "Invalid upload action."
    );
  } catch (error) {
    console.error("PDF upload API error:", error);

    return sendError(
      res,
      500,
      error.message || "PDF upload failed. Please try again."
    );
  }
}
