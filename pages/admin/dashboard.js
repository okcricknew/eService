import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  deleteDoc,
  doc,
  setDoc,
} from "firebase/firestore";
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from "firebase/storage";

import { db, storage } from "../../lib/firebase";
import CertificateCard from "../../components/CertificateCard";

export default function AdminDashboard() {
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, "documents"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setItems(
          snapshot.docs.map((document) => ({
            id: document.id,
            ...document.data(),
          }))
        );
        setLoading(false);
      },
      (err) => {
        console.error("Documents loading error:", err);
        setError(err.message || "Documents load nahi ho paaye.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  async function handleUpload(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!title.trim()) {
      setError("Title enter karein.");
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
      setError("Only PDF files allowed hain.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError("Maximum PDF size 20 MB hai.");
      return;
    }

    try {
      const signature = await file.slice(0, 5).text();

      if (signature !== "%PDF-") {
        setError("Selected file valid PDF nahi hai.");
        return;
      }

      setBusy(true);

      const newDocRef = doc(collection(db, "documents"));

      const cleanName = file.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );

      const storagePath = `pdfs/${newDocRef.id}/${cleanName}`;
      const fileRef = ref(storage, storagePath);

      await uploadBytes(fileRef, file, {
        contentType: "application/pdf",
      });

      const downloadURL = await getDownloadURL(fileRef);

      await setDoc(newDocRef, {
        title: title.trim(),
        fileName: file.name,
        storagePath,
        downloadURL,
        createdAt: serverTimestamp(),
      });

      setTitle("");
      setFile(null);

      e.target.reset();

      setMessage("PDF upload ho gayi. QR code generate ho jayega.");
    } catch (err) {
      console.error("Upload error:", err);
      setError(err.message || "PDF upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item) {
    const confirmed = window.confirm(
      `"${item.title}" delete karna hai?`
    );

    if (!confirmed) return;

    setDeletingId(item.id);
    setError("");
    setMessage("");

    try {
      await deleteDoc(doc(db, "documents", item.id));

      if (item.storagePath) {
        try {
          await deleteObject(ref(storage, item.storagePath));
        } catch (storageError) {
          console.warn("Storage file deletion warning:", storageError);
        }
      }

      setMessage("Document delete ho gaya.");
    } catch (err) {
      console.error("Delete error:", err);
      setError(err.message || "Delete failed.");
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
            Upload and manage your PDF documents
          </p>
        </div>
      </header>

      <form className="upload-panel" onSubmit={handleUpload}>
        <label htmlFor="title">Document Title</label>

        <input
          id="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter document title"
          required
        />

        <label htmlFor="pdf">Select PDF File</label>

        <input
          id="pdf"
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          required
        />

        <p className="hint">
          PDF only. Maximum file size: 20 MB.
        </p>

        {error && (
          <p className="error-message">{error}</p>
        )}

        {message && (
          <p className="success-message">{message}</p>
        )}

        <button
          type="submit"
          className="primary-button"
          disabled={busy}
        >
          {busy ? "Uploading..." : "Upload & Generate QR"}
        </button>
      </form>

      <section className="public-section">
        <h2>Uploaded Documents</h2>

        {loading && (
          <p className="message">Loading documents...</p>
        )}

        {!loading && items.length === 0 && (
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
