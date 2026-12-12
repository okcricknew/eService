import { requireAdmin } from "../../lib/adminAuth";
import crypto from "crypto";
import { adminDb } from "../../lib/firebaseAdmin";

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
    const { id } = req.body || {};

    if (
      typeof id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,150}$/.test(id)
    ) {
      return sendError(res, 400, "Invalid document ID.");
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return sendError(
        res,
        500,
        "Cloudinary environment variables are missing."
      );
    }

    const documentRef = adminDb
      .collection("documents")
      .doc(id);

    const snapshot = await documentRef.get();

    if (!snapshot.exists) {
      return sendError(res, 404, "Document not found.");
    }

    const data = snapshot.data();
    const publicId = data.publicId;

    // Delete the PDF from Cloudinary first.
    if (
      data.storageProvider === "cloudinary" ||
      typeof publicId === "string"
    ) {
      if (
        typeof publicId !== "string" ||
        publicId !== `eservice/pdfs/${id}.pdf`
      ) {
        return sendError(
          res,
          400,
          "Invalid Cloudinary file reference."
        );
      }

      const timestamp = Math.floor(Date.now() / 1000);

      const parameters = {
        public_id: publicId,
        timestamp,
      };

      const signature = createSignature(
        parameters,
        apiSecret
      );

      const formData = new URLSearchParams();

      formData.append("public_id", publicId);
      formData.append("timestamp", String(timestamp));
      formData.append("api_key", apiKey);
      formData.append("signature", signature);

      const cloudinaryResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/raw/destroy`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: formData.toString(),
        }
      );

      const responseText = await cloudinaryResponse.text();

      let cloudinaryResult;

      try {
        cloudinaryResult = responseText
          ? JSON.parse(responseText)
          : {};
      } catch {
        return sendError(
          res,
          502,
          "Cloudinary returned an invalid response."
        );
      }

      if (
        !cloudinaryResponse.ok ||
        !["ok", "not found"].includes(cloudinaryResult.result)
      ) {
        console.error(
          "Cloudinary delete response:",
          cloudinaryResult
        );

        return sendError(
          res,
          502,
          cloudinaryResult.error?.message ||
            "Cloudinary PDF delete failed."
        );
      }
    } else if (data.storagePath) {
      // Old Firebase Storage records are not deleted automatically.
      return sendError(
        res,
        409,
        "This is an older Firebase Storage document. Its file must be migrated or removed separately."
      );
    }

    // Delete Firestore metadata only after Cloudinary deletion succeeds.
    await documentRef.delete();

    return res.status(200).json({
      success: true,
      message: "Document deleted successfully.",
      id,
    });
  } catch (error) {
    console.error("PDF delete API error:", error);

    return sendError(
      res,
      500,
      error.message || "Document delete failed."
    );
  }
}
