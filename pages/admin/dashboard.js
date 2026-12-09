import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, onSnapshot, orderBy, query, serverTimestamp, deleteDoc, doc, setDoc } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "../../lib/firebase";
import CertificateCard from "../../components/CertificateCard";

export default function AdminDashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      if (!current || current.uid !== process.env.NEXT_PUBLIC_ADMIN_UID) {
        setUser(null);
        setAuthReady(true);
        router.replace("/admin/login");
      } else {
        setUser(current);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "documents"), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => setError(err.message));
  }, [user]);

  async function handleUpload(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!user || user.uid !== process.env.NEXT_PUBLIC_ADMIN_UID) return setError("Admin permission required.");
    if (!title.trim()) return setError("Title enter karein.");
    if (!file) return setError("PDF file select karein.");
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setError("Only PDF files are allowed.");
    if (file.size > 20 * 1024 * 1024) return setError("Maximum PDF size 20 MB hai.");
    const signature = await file.slice(0, 5).text();
    if (signature !== "%PDF-") return setError("Selected file valid PDF nahi hai.");

    setBusy(true);
    try {
      const newDocRef = doc(collection(db, "documents"));
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `pdfs/${newDocRef.id}/${cleanName}`;
      const fileRef = ref(storage, storagePath);
      await uploadBytes(fileRef, file, { contentType: "application/pdf" });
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
      setMessage("PDF upload ho gayi aur QR code generate ho gaya.");
    } catch (err) {
      console.error(err);
      setError(err.message || "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`"${item.title}" delete karna hai?`)) return;
    setDeletingId(item.id);
    setError("");
    try {
      await deleteDoc(doc(db, "documents", item.id));
      if (item.storagePath) {
        try { await deleteObject(ref(storage, item.storagePath)); }
        catch (storageError) { console.warn("Storage file may already be missing", storageError); }
      }
      setMessage("Document delete ho gaya.");
    } catch (err) {
      setError(err.message || "Delete failed.");
    } finally {
      setDeletingId("");
    }
  }

  async function handleLogout() {
    await signOut(auth);
    router.replace("/admin/login");
  }

  if (!authReady || !user) return <main className="page-shell"><p className="message">Checking admin access…</p></main>;

  return (
    <main className="page-shell">
      <header className="topbar">
        <div><h1>Certificate Admin</h1><p className="subtitle">Upload and manage PDF certificates</p></div>
        <button className="admin-link" onClick={handleLogout}>Logout</button>
      </header>

      <form className="upload-panel" onSubmit={handleUpload}>
        <label htmlFor="title">Title</label>
        <input id="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter title" required />
        <label htmlFor="pdf">PDF file</label>
        <input id="pdf" type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
        <p className="hint">Only PDF files are allowed. Maximum size: 20 MB.</p>
        {error && <p className="error-message">{error}</p>}
        {message && <p className="success-message">{message}</p>}
        <button className="primary-button" disabled={busy}>{busy ? "Uploading…" : "Upload & generate QR"}</button>
      </form>

      <section className="public-section">
        <h2>Uploaded certificates</h2>
        <div className="certificate-list">
          {items.length === 0 ? <p className="message">Abhi koi PDF upload nahi hui hai.</p> : items.map((item) => (
            <CertificateCard key={item.id} item={item} onDelete={handleDelete} deleting={deletingId === item.id} />
          ))}
        </div>
      </section>
    </main>
  );
    }
          
