
import { adminDb, adminStorage } from "../../lib/firebaseAdmin";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  try {
    const { id } = req.body || {};

    if (
      typeof id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,150}$/.test(id)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const documentRef = adminDb
      .collection("documents")
      .doc(id);

    const snapshot = await documentRef.get();

    if (!snapshot.exists) {
      return res.status(404).json({
        success: false,
        message: "Document not found.",
      });
    }

    const data = snapshot.data();
    const storagePath = data.storagePath;

    // Only delete files belonging to this document.
    if (
      typeof storagePath === "string" &&
      storagePath.startsWith(`pdfs/${id}/`)
    ) {
      try {
        await adminStorage
          .bucket()
          .file(storagePath)
          .delete();
      } catch (storageError) {
        if (storageError.code !== 404) {
          throw storageError;
        }
      }
    }

    await documentRef.delete();

    return res.status(200).json({
      success: true,
      message: "Document deleted successfully.",
      id,
    });
  } catch (error) {
    console.error("Public PDF delete error:", error);

    return res.status(500).json({
      success: false,
      message: "Document delete failed.",
    });
  }
}
