import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth } from "../../lib/firebase";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const result = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      if (result.user.uid !== process.env.NEXT_PUBLIC_ADMIN_UID) {
        await signOut(auth);
        throw new Error("Is account ko admin access nahi hai.");
      }

      const idToken = await result.user.getIdToken(true);

      const sessionResponse = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idToken }),
      });

      const sessionResult = await sessionResponse.json();

      if (!sessionResponse.ok || !sessionResult.success) {
        throw new Error(
          sessionResult.message || "Admin session create nahi hua."
        );
      }

      // Server-side HttpOnly session cookie now protects admin pages/APIs.
      await signOut(auth);
      router.replace("/admin/dashboard");
    } catch (err) {
      console.error("Admin login error:", err);
      setError(
        err.message || "Login failed. Email/password check karein."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Admin Login</h1>

        <label htmlFor="admin-email">Email</label>
        <input
          id="admin-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          autoComplete="username"
        />

        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          autoComplete="current-password"
        />

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}

        <button
          className="primary-button"
          type="submit"
          disabled={busy}
        >
          {busy ? "Please wait…" : "Login"}
        </button>

        <Link href="/" className="back-link">
          Back to homepage
        </Link>
      </form>
    </main>
  );
}
