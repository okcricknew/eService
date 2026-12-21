import { adminDb } from "../../../lib/firebaseAdmin";

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return sendError(res, 405, "Method not allowed.");
  }

  try {
    const pdfName = req.query.pdfName;

    if (
      typeof pdfName !== "string" ||
      !/^[a-zA-Z0-9._-]{1,120}$/i.test(pdfName)
    ) {
      return sendError(res, 400, "Invalid PDF identifier.");
    }

    let data = null;
    let actualFileName = "document.pdf";

    // New QR URLs use the short Firestore document ID.
    if (/^[a-f0-9]{12}$/i.test(pdfName)) {
      const documentSnapshot = await adminDb
        .collection("documents")
        .doc(pdfName)
        .get();

      if (documentSnapshot.exists) {
        data = documentSnapshot.data();
        actualFileName = data.fileName || actualFileName;
      }
    }

    // Keep the existing filename-based API route working for older links.
    if (!data && pdfName.toLowerCase().endsWith(".pdf")) {
      const snapshot = await adminDb
        .collection("documents")
        .where("fileName", "==", pdfName)
        .limit(1)
        .get();

      if (!snapshot.empty) {
        data = snapshot.docs[0].data();
        actualFileName = data.fileName || pdfName;
      }
    }

    if (!data) {
      return sendError(res, 404, "PDF not found.");
    }

    if (
      !data ||
      typeof data.downloadURL !== "string"
    ) {
      return sendError(res, 404, "PDF URL not found.");
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

    let parsedURL;

    try {
      parsedURL = new URL(data.downloadURL);
    } catch {
      return sendError(res, 400, "Invalid PDF URL.");
    }

    const validCloudinaryURL =
      parsedURL.protocol === "https:" &&
      parsedURL.hostname === "res.cloudinary.com" &&
      cloudName &&
      parsedURL.pathname.startsWith(
        `/${cloudName}/raw/upload/`
      );

    const validFirebaseURL =
      parsedURL.protocol === "https:" &&
      parsedURL.hostname ===
        "firebasestorage.googleapis.com";

    if (!validCloudinaryURL && !validFirebaseURL) {
      return sendError(res, 403, "PDF source is not allowed.");
    }

    const headers = {};

    if (req.headers.range) {
      headers.Range = req.headers.range;
    }

    const pdfResponse = await fetch(data.downloadURL, {
      method: req.method,
      headers,
      redirect: "follow",
    });

    if (!pdfResponse.ok && pdfResponse.status !== 206) {
      console.error(
        "PDF source response:",
        pdfResponse.status,
        pdfResponse.statusText
      );

      return sendError(
        res,
        pdfResponse.status === 404 ? 404 : 502,
        "PDF could not be loaded."
      );
    }

    res.status(pdfResponse.status);

    res.setHeader("Content-Type", "application/pdf");
    const forceDownload = req.query.download === "1";

    res.setHeader(
      "Content-Disposition",
      `${forceDownload ? "attachment" : "inline"}; filename="${actualFileName}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=3600");

    const contentLength =
      pdfResponse.headers.get("content-length");

    const contentRange =
      pdfResponse.headers.get("content-range");

    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }

    if (contentRange) {
      res.setHeader("Content-Range", contentRange);
    }

    if (req.method === "HEAD") {
      return res.end();
    }

    const buffer = Buffer.from(
      await pdfResponse.arrayBuffer()
    );

    return res.send(buffer);
  } catch (error) {
    console.error("Direct PDF response error:", error);

    return sendError(
      res,
      500,
      "PDF load nahi ho paayi."
    );
  }
}
