import { requireAdmin } from "../../lib/adminAuth";
import crypto from "crypto";
import { adminDb } from "../../lib/firebaseAdmin";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary environment variables are missing.");
  }

  return { cloudName, apiKey, apiSecret };
}

function createSignature(parameters, apiSecret) {
  const signatureString = Object.keys(parameters)
    .sort()
    .map((key) => `${key}=${parameters[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(signatureString + apiSecret)
    .digest("hex");
}

function safeFileName(name) {
  return String(name || "document.pdf")
    .split(/[\\/]/)
    .pop()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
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

  if (!(await requireAdmin(req, res))) {
    return;
  }

  try {
    const { cloudName, apiKey, apiSecret } =
      getCloudinaryConfig();

    const { action } = req.body || {};

    // Generate signed Cloudinary upload parameters.
    if (action === "create-upload") {
      const { title, fileName, fileSize } = req.body || {};

      if (!title || !String(title).trim()) {
        return sendError(res, 400, "Document title is required.");
      }

      if (
        !fileName ||
        !String(fileName).toLowerCase().endsWith(".pdf")
      ) {
        return sendError(res, 400, "Please select a valid PDF.");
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
          "PDF size must be 10 MB or less on the current Cloudinary Free setup."
        );
      }

      // Short, high-entropy ID used in the public root URL and QR code.
      const documentId = crypto.randomBytes(8)
        .toString("hex")
        .slice(0, 12);
      const timestamp = Math.floor(Date.now() / 1000);
      const folder = "eservice/pdfs";
      const publicId = `${documentId}.pdf`;

      const parameters = {
        folder,
        public_id: publicId,
        timestamp,
      };

      const signature = createSignature(
        parameters,
        apiSecret
      );

      return res.status(200).json({
        success: true,
        cloudName,
        apiKey,
        timestamp,
        folder,
        publicId,
        signature,
        documentId,
        title: String(title).trim().slice(0, 200),
        fileName: safeFileName(fileName),
      });
    }

    // Verify uploaded PDF with Cloudinary before saving Firestore.
    if (action === "finalize-upload") {
      const {
        documentId,
        publicId,
        title,
        fileName,
      } = req.body || {};

      if (
        !documentId ||
        !publicId ||
        !title ||
        !fileName
      ) {
        return sendError(
          res,
          400,
          "Required document details are missing."
        );
      }

      if (
        !/^[a-zA-Z0-9-]+$/.test(documentId) ||
        publicId !== `eservice/pdfs/${documentId}.pdf`
      ) {
        return sendError(res, 400, "Invalid document details.");
      }

      const auth = Buffer.from(
        `${apiKey}:${apiSecret}`
      ).toString("base64");

      const resourceURL =
        `https://api.cloudinary.com/v1_1/${cloudName}` +
        `/resources/raw/upload/${encodeURIComponent(publicId)}`;

      const verifyResponse = await fetch(resourceURL, {
        headers: {
          Authorization: `Basic ${auth}`,
        },
      });

      if (!verifyResponse.ok) {
        return sendError(
          res,
          400,
          "Cloudinary could not verify the uploaded PDF."
        );
      }

      const resource = await verifyResponse.json();

      if (
        resource.resource_type !== "raw" ||
        Number(resource.bytes) <= 0 ||
        Number(resource.bytes) > MAX_FILE_SIZE
      ) {
        return sendError(
          res,
          400,
          "Uploaded file is invalid or exceeds the size limit."
        );
      }

      const downloadURL =
        `https://res.cloudinary.com/${cloudName}/raw/upload/` +
        encodeURI(publicId);

      await adminDb
        .collection("documents")
        .doc(documentId)
        .set({
          title: String(title).trim().slice(0, 200),
          fileName: safeFileName(fileName),
          publicId,
          downloadURL,
          storageProvider: "cloudinary",
          createdAt: new Date(),
        });

      return res.status(201).json({
        success: true,
        message: "PDF uploaded successfully.",
        document: {
          id: documentId,
          title: String(title).trim().slice(0, 200),
          fileName: safeFileName(fileName),
          publicId,
          downloadURL,
        },
      });
    }

    return sendError(res, 400, "Invalid upload action.");
  } catch (error) {
    console.error("Cloudinary PDF upload API error:", error);

    return sendError(
      res,
      500,
      error.message || "PDF upload failed."
    );
  }
      }
