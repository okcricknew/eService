import { requireAdmin } from "../../lib/adminAuth";
import { adminDb } from "../../lib/firebaseAdmin";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");

    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  if (!(await requireAdmin(req, res))) {
    return;
  }

  try {
    const snapshot = await adminDb
      .collection("documents")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const documents = snapshot.docs.map((document) => {
      const data = document.data();

      const createdAt = data.createdAt?.toDate
        ? data.createdAt.toDate().toISOString()
        : data.createdAt instanceof Date
          ? data.createdAt.toISOString()
          : null;

      return {
        id: document.id,
        title: data.title || "Untitled Document",
        fileName: data.fileName || "document.pdf",
        publicId: data.publicId || "",
        storageProvider: data.storageProvider || "firebase",
        storagePath: data.storagePath || "",
        downloadURL: data.downloadURL || "",
        createdAt,
      };
    });

    return res.status(200).json({
      success: true,
      total: documents.length,
      documents,
    });
  } catch (error) {
    console.error("Documents API error:", error);

    return res.status(500).json({
      success: false,
      message: "Documents load nahi ho paaye.",
    });
  }
}
