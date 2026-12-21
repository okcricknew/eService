import { useState } from "react";
import QRCode from "qrcode";
import CertificateCard from "../../components/CertificateCard";

const QR_OPTIONS = {
  errorCorrectionLevel: "H",
  margin: 2,
  width: 320,
  color: {
    dark: "#000000",
    light: "#ffffff",
  },
};

function createQRContent(item, origin) {
  const title = String(item?.title || "Untitled Document")
    .replace(/[\r\n]+/g, " ")
    .trim();
  const documentId = String(item?.id || "").trim();
  const pdfUrl = `${origin}/${encodeURIComponent(documentId)}`;

  // Keep only the document title and unique document URL.
  return `${title}\n${pdfUrl}`;
}

export async function getServerSideProps({ req }) {
  const { verifyAdminRequest } = await import("../../lib/adminAuth");
  const adminUser = await verifyAdminRequest(req);

  if (!adminUser) {
    return {
      redirect: {
        destination: "/admin/login",
        permanent: false,
      },
    };
  }

  try {
    const { adminDb } = await import("../../lib/firebaseAdmin");

    // Same website origin used by View PDF and QR.
    const protocol =
      req.headers["x-forwarded-proto"]?.split(",")[0] || "https";

    const host =
      req.headers["x-forwarded-host"] ||
      req.headers.host;

    const origin = host ? `${protocol}://${host}` : "";

    const snapshot = await adminDb
      .collection("documents")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const initialDocuments = await Promise.all(
      snapshot.docs.map(async (document) => {
        const data = document.data();

        const item = {
          id: document.id,
          title: data.title || "Untitled Document",
          fileName: data.fileName || "document.pdf",
          publicId: data.publicId || "",
          storageProvider: data.storageProvider || "",
          downloadURL: data.downloadURL || "",
          createdAt: data.createdAt?.toDate
            ? data.createdAt.toDate().toISOString()
            : null,
        };

        let initialQr = "";

        if (origin && item.id) {
          try {
            const qrContent = createQRContent(item, origin);

            initialQr = await QRCode.toDataURL(
              qrContent,
              QR_OPTIONS
            );
          } catch (qrError) {
            console.error(
              `QR generation error for ${item.fileName}:`,
              qrError
            );
          }
        }

        return {
          ...item,
          initialQr,
        };
      })
    );

    return {
      props: {
        initialDocuments,
        serverError: false,
      },
    };
  } catch (error) {
    console.error("Admin dashboard SSR error:", error);

    return {
      props: {
        initialDocuments: [],
        serverError: true,
      },
    };
  }
}

async function readApiResponse(response) {
  const text = await response.text();

  let result;

  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      `Invalid server response (${response.status}).`
    );
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || `Request failed (${response.status}).`
    );
  }

  return result;
}

export default function AdminDashboard({
  initialDocuments = [],
  serverError = false,
}) {
  const [items, setItems] = useState(initialDocuments);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);

  async function handleLogout() {
    try {
      await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
      });
    } finally {
      window.location.href = "/admin/login";
    }
  }

  async function handleUpload(event) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!title.trim()) {
      setError("Document title enter karein.");
      return;
    }

    if (!file) {
      setError("PDF file select karein.");
      return;
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Sirf PDF files allowed hain.");
      return;
    }

    if (file.size <= 0) {
      setError("Selected PDF empty hai.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Maximum PDF size 10 MB hai.");
      return;
    }

    setBusy(true);

    try {
      // STEP 1: Get signed Cloudinary upload parameters.
      const createResponse = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "create-upload",
          title: title.trim(),
          fileName: file.name,
          fileSize: file.size,
        }),
      });

      const uploadDetails = await readApiResponse(
        createResponse
      );

      if (
        !uploadDetails.cloudName ||
        !uploadDetails.apiKey ||
        !uploadDetails.signature ||
        !uploadDetails.publicId
      ) {
        throw new Error(
          "Cloudinary upload details incomplete hain."
        );
      }

      // STEP 2: Upload PDF directly to Cloudinary.
      const cloudinaryForm = new FormData();

      cloudinaryForm.append("file", file);
      cloudinaryForm.append(
        "api_key",
        uploadDetails.apiKey
      );
      cloudinaryForm.append(
        "timestamp",
        String(uploadDetails.timestamp)
      );
      cloudinaryForm.append(
        "folder",
        uploadDetails.folder
      );
      cloudinaryForm.append(
        "public_id",
        uploadDetails.publicId
      );
      cloudinaryForm.append(
        "signature",
        uploadDetails.signature
      );

      const cloudinaryResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${uploadDetails.cloudName}/raw/upload`,
        {
          method: "POST",
          body: cloudinaryForm,
        }
      );

      const cloudinaryText =
        await cloudinaryResponse.text();

      let cloudinaryResult;

      try {
        cloudinaryResult = JSON.parse(cloudinaryText);
      } catch {
        throw new Error(
          "Cloudinary ne invalid response diya."
        );
      }

      if (
        !cloudinaryResponse.ok ||
        !cloudinaryResult.public_id
      ) {
        throw new Error(
          cloudinaryResult.error?.message ||
          "Cloudinary PDF upload failed."
        );
      }

      // STEP 3: Verify upload and save Firestore record.
      const finalizeResponse = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "finalize-upload",
          documentId: uploadDetails.documentId,
          publicId: cloudinaryResult.public_id,
          title: uploadDetails.title,
          fileName: uploadDetails.fileName,
        }),
      });

      const result = await readApiResponse(
        finalizeResponse
      );

      const newDocument = {
        ...result.document,
        createdAt: new Date().toISOString(),
      };

      // Generate QR immediately for the newly uploaded PDF.
      const qrContent = createQRContent(
        newDocument,
        window.location.origin
      );

      let initialQr = "";

      try {
        initialQr = await QRCode.toDataURL(
          qrContent,
          QR_OPTIONS
        );
      } catch (qrError) {
        console.error("QR generation error:", qrError);
      }

      const documentWithQr = {
        ...newDocument,
        initialQr,
      };

      setItems((previous) => [
        documentWithQr,
        ...previous.filter(
          (item) => item.id !== documentWithQr.id
        ),
      ]);

      setTitle("");
      setFile(null);
      setFileInputKey((previous) => previous + 1);

      setMessage(
        "PDF upload successful! QR code ready hai."
      );
    } catch (uploadError) {
      console.error("Cloudinary upload error:", uploadError);

      setError(
        uploadError.message ||
        "PDF upload failed. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item) {
    const confirmed = window.confirm(
      `"${item.title}" permanently delete karna hai?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setDeletingId(item.id);

    try {
      const response = await fetch("/api/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: item.id,
        }),
      });

      const result = await readApiResponse(response);

      setItems((previous) =>
        previous.filter(
          (document) => document.id !== item.id
        )
      );

      setMessage(
        result.message || "Document successfully delete ho gaya."
      );
    } catch (deleteError) {
      console.error("Delete error:", deleteError);

      setError(
        deleteError.message || "Document delete nahi hua."
      );
    } finally {
      setDeletingId("");
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <div>
          <h1>Certificate Admin</h1>
        </div>
        <button
          type="button"
          className="logout-button"
          onClick={handleLogout}
        >
          Logout
        </button>
      </header>

      <form className="upload-panel" onSubmit={handleUpload}>
        <label htmlFor="document-title">
          Title
        </label>

        <input
          id="document-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. OkCrick.In"
          maxLength={200}
          required
        />

        <label htmlFor="pdf-file">
          PDF file
        </label>

        <input
          key={fileInputKey}
          id="pdf-file"
          type="file"
          accept=".pdf,application/pdf"
          onChange={(event) =>
            setFile(event.target.files?.[0] || null)
          }
          required
        />

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}

        {message && (
          <p className="success-message" role="status">
            {message}
          </p>
        )}

        <button
          type="submit"
          className="primary-button"
          disabled={busy}
        >
          {busy ? "Uploading..." : "Upload & generate QR"}
        </button>
      </form>

      <section className="public-section">
        <h2>
          Uploaded certificates
        </h2>

        {serverError && (
          <p className="error-message">
            Server se documents load nahi ho paaye.
            Firebase Admin configuration check karein.
          </p>
        )}

        {!serverError && items.length === 0 && (
          <p className="message">
            Abhi koi PDF upload nahi hui hai.
          </p>
        )}

        <div className="certificate-list">
          {items.map((item) => (
            <CertificateCard
              key={item.id}
              item={item}
              initialQr={item.initialQr || ""}
              onDelete={handleDelete}
              deleting={deletingId === item.id}
            />
          ))}
        </div>
      </section>

      <footer className="footer">
        Certificate Admin
      </footer>
    </main>
  );
        }
