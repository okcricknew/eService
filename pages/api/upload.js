
import formidable from "formidable";
import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

import { adminDb, adminStorage } from "../../../lib/firebaseAdmin";

export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;

function parseForm(req) {
  const form = formidable({
    multiples: false,
    maxFiles: 1,
    maxFileSize: MAX_FILE_SIZE,
    allowEmptyFiles: false,
  });

  return new Promise((resolve, reject) => {
    form.parse(req, (error, fields, files) => {
      if (error) {
        reject(error);
        return;
      }

      resolve({ fields, files });
    });
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  let uploadedFile = null;

  try {
    const { fields, files } = await parseForm(req);

    const titleValue = fields.title;
    const title = Array.isArray(titleValue)
      ? titleValue[0]
      : titleValue;

    const pdfValue = files.pdf;
    const pdf = Array.isArray(pdfValue)
      ? pdfValue[0]
      : pdfValue;

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: "Document title is required.",
      });
    }

    if (!pdf) {
      return res.status(400).json({
        success: false,
        message: "Please select a PDF file.",
      });
    }

    if (pdf.size > MAX_FILE_SIZE) {
      return res.status(413).json({
        success: false,
        message: "Maximum PDF size is 20 MB.",
      });
    }

    const buffer = await fs.readFile(pdf.filepath);

    // Check actual PDF file signature.
    if (buffer.subarray(0, 5).toString() !== "%PDF-") {
      return res.status(400).json({
        success: false,
        message: "Invalid PDF file.",
      });
    }

    const documentRef = adminDb.collection("documents").doc();
    const documentId = documentRef.id;

    const originalName =
      pdf.originalFilename || "document.pdf";

    const safeName = path
      .basename(originalName)
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120);

    const storagePath = `pdfs/${documentId}/${safeName}`;
    const bucket = adminStorage.bucket();
    const file = bucket.file(storagePath);
    const downloadToken = randomUUID();

    uploadedFile = file;

    await file.save(buffer, {
      resumable: false,
      metadata: {
        contentType: "application/pdf",
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
        },
      },
    });

    const downloadURL =
      `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
      `${encodeURIComponent(storagePath)}?alt=media&token=${downloadToken}`;

    await documentRef.set({
      title: String(title).trim().slice(0, 200),
      fileName: originalName,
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
        fileName: originalName,
        storagePath,
        downloadURL,
      },
    });
  } catch (error) {
    console.error("Public PDF upload error:", error);

    if (uploadedFile) {
      try {
        await uploadedFile.delete();
      } catch (cleanupError) {
        console.error("Upload cleanup error:", cleanupError);
      }
    }

    const status =
      error.code === 1009 || error.httpCode === 413
        ? 413
        : 500;

    return res.status(status).json({
      success: false,
      message:
        status === 413
          ? "PDF size must be 20 MB or less."
          : "PDF upload failed. Please try again.",
    });
  }
}
