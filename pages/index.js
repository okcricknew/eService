import Link from "next/link";
import QRCode from "qrcode";
import { adminDb } from "../lib/firebaseAdmin";
import CertificateCard from "../components/CertificateCard";

export async function getServerSideProps({ req }) {
  try {
    const snapshot = await adminDb.collection("documents").orderBy("createdAt", "desc").get();
    const forwardedProto = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    const origin = (process.env.NEXT_PUBLIC_SITE_URL || `${forwardedProto}://${host}`).replace(/\\/$/, "");

    const items = await Promise.all(snapshot.docs.map(async (document) => {
      const data = document.data();
      const qr = await QRCode.toDataURL(`${origin}/pdf/${document.id}`, {
        errorCorrectionLevel: "H", margin: 2, width: 220,
        color: { dark: "#000000", light: "#ffffff" },
      });
      return {
        id: document.id,
        title: data.title || "",
        fileName: data.fileName || "",
        downloadURL: data.downloadURL || "",
        displayId: data.displayId || document.id.slice(0, 8).toUpperCase(),
        qr,
      };
    }));

    return { props: { items, loadError: false } };
  } catch (error) {
    console.error("SSR homepage error:", error);
    return { props: { items: [], loadError: true } };
  }
}

export default function Home({ items, loadError }) {
  return (
    <main className="page-shell">
      <header className="topbar">
        <div><h1>Certificate List</h1><p className="subtitle">View and download your documents</p></div>
        <Link className="admin-link" href="/admin/login">Admin</Link>
      </header>
      <section className="public-section">
        <h2>Uploaded certificates</h2>
        {loadError && <p className="error-message">Certificates load nahi ho paaye. Firebase Admin environment configuration check karein.</p>}
        {!loadError && items.length === 0 && <p className="message">Abhi koi PDF upload nahi hui hai.</p>}
        <div className="certificate-list">
          {items.map((item) => <CertificateCard key={item.id} item={item} initialQr={item.qr} />)}
        </div>
      </section>
      <footer className="footer">PDF QR Platform</footer>
    </main>
  );
          }
