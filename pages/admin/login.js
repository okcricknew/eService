import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { onAuthStateChanged, signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../../lib/firebase";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && user.uid === process.env.NEXT_PUBLIC_ADMIN_UID) router.replace("/admin/dashboard");
    });
    return () => unsub();
  }, [router]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (result.user.uid !== process.env.NEXT_PUBLIC_ADMIN_UID) {
        await auth.signOut();
        throw new Error("Is account ko admin access nahi hai.");
      }
      router.push("/admin/dashboard");
    } catch (err) {
      setError(err.message || "Login failed. Email/password check karein.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Admin Login</h1>
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        {error && <p className="error-message">{error}</p>}
        <button className="primary-button" disabled={busy}>{busy ? "Please wait…" : "Login"}</button>
        <Link href="/" className="back-link">Back to public website</Link>
      </form>
    </main>
  );
  }
