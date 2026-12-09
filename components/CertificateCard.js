import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function CertificateCard({ item, onDelete, deleting = false, initialQr = "" }) {
  const [qr, setQr] = useState(initialQr);
  const [qrError, setQrError] = useState("");

  const pdfUrl = typeof window !== "undefined"
    ? `${window.location.origin}/pdf/${item.id}`
    : "";

  useEffect(() => {
    let active = true;
    if (!pdfUrl || initialQr) return;
    QRCode.toDataURL(pdfUrl, {
      errorCorrectionLevel: "H",
      margin: 2,
      width: 220,
      color: { dark: "#000000", light: "#ffffff" },
    }).then((url) => {
      if (active) setQr(url);
    }).catch(() => {
      if (active) setQrError("QR code could not be generated");
    });
    return () => { active = false; };
  }, [pdfUrl, initialQr]);

  const safeName = (item.fileName || "document.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");

  return (
    <article className="certificate-card">
      <div className="qr-wrap">
        {qr ? <img className="qr-image" src={qr} alt={`QR code for ${item.title}`} /> : <div className="qr-placeholder">{qrError || "Generating QR…"}</div>}
      </div>
      <div className="certificate-info">
        <div className="certificate-id">{item.displayId || item.id.slice(0, 8).toUpperCase()}</div>
        <h3>{item.title}</h3>
        <p className="file-name">{item.fileName}</p>
        <a className="pdf-link" href={item.downloadURL} target="_blank" rel="noreferrer">{item.fileName}</a>
        <div className="card-actions">
          <a className="action-button" href={`/pdf/${item.id}`}>View PDF</a>
          {qr ? <a className="action-button" href={qr} download={`QR-${safeName.replace(/\.pdf$/i, "")}.png`}>Download QR</a> : <button className="action-button" disabled>Download QR</button>}
          {onDelete && <button className="action-button delete-button" onClick={() => onDelete(item)} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>}
        </div>
      </div>
    </article>
  );
    }
    
