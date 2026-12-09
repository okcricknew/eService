import { useState } from "react";
import CertificateCard from "../../components/CertificateCard";

export async function getServerSideProps() {
  try {
    const { adminDb } = await import("../../lib/firebaseAdmin");

    const snapshot = await adminDb
      .collection("documents")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const initialDocuments = snapshot.docs.map((document) => {
      const data = document.data();

      return {
        id: document.id,
        title: data.title || "Untitled Document",
        fileName: data.fileName || "document.pdf",
        storagePath: data.storagePath || "",
        downloadURL: data.downloadURL || "",
        createdAt: data.createdAt?.toDate
          ? data.createdAt.toDate().toISOString()
          : null,
      };
    });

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

    if (file.size > 20 * 1024 * 1024) {
      setError("Maximum PDF size 20 MB hai.");
      return;
    }

    setBusy(true);

    try {
      const formData = new FormData();

      formData.append("title", title.trim());
      formData.append("pdf", file);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "PDF upload failed."
        );
      }

      const newDocument = {
        ...result.document,
        createdAt: new Date().toISOString(),
      };

      setItems((previous) => [
        newDocument,
        ...previous.filter(
          (item) => item.id !== newDocument.id
        ),
      ]);

      setTitle("");
      setFile(null);
      setFileInputKey((previous) => previous + 1);

      setMessage("PDF upload successful! QR code ready hai.");
    } catch (uploadError) {
      console.error("Upload error:", uploadError);

      setError(
        uploadError.message || "PDF upload nahi ho paayi."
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

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Delete failed."
        );
      }

      setItems((previous) =>
        previous.filter((document) => document.id !== item.id)
      );

      setMessage("Document successfully delete ho gaya.");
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
          <h1>PDF QR Admin</h1>
          <p className="subtitle">
            Upload, manage and share your PDF documents
          </p>
        </div>
      </header>

      <form className="upload-panel" onSubmit={handleUpload}>
        <label htmlFor="document-title">
          Document Title
        </label>

        <input
          id="document-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Enter document title"
          maxLength={200}
          required
        />

        <label htmlFor="pdf-file">
          Select PDF File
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

        <p className="hint">
          PDF only. Maximum file size: 20 MB.
        </p>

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
          {busy ? "Uploading PDF..." : "Upload & Generate QR"}
        </button>
      </form>

      <section className="public-section">
        <h2>
          Uploaded Documents ({items.length})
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
              onDelete={handleDelete}
              deleting={deletingId === item.id}
            />
          ))}
        </div>
      </section>

      <footer className="footer">
        PDF QR Platform
      </footer>
    </main>
  );
}
