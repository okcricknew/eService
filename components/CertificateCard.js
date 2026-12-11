import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function CertificateCard({
  item,
  initialQr,
  onDelete,
  deleting = false,
}) {
  const [qr, setQr] = useState(initialQr || "");
  const [qrError, setQrError] = useState("");

  // Use the unique document ID for both View PDF and QR.
  // Keep the old filename route as fallback for older records.
  const pdfPath = item?.id
    ? `/pdf/${encodeURIComponent(item.id)}`
    : item?.fileName
      ? `/${encodeURIComponent(item.fileName)}`
      : "#";

  useEffect(() => {
    let cancelled = false;

    async function generateQR() {
      if (initialQr) {
        setQr(initialQr);
        return;
      }

      if (!item?.fileName || typeof window === "undefined") {
        return;
      }

      try {
        // QR and View PDF use exactly the same destination.
        const pdfUrl = new URL(
          pdfPath,
          window.location.origin
        ).toString();

        const qrData = await QRCode.toDataURL(pdfUrl, {
          errorCorrectionLevel: "H",
          margin: 2,
          width: 320,
          color: {
            dark: "#000000",
            light: "#ffffff",
          },
        });

        if (!cancelled) {
          setQr(qrData);
          setQrError("");
        }
      } catch (error) {
        console.error("QR generation error:", error);

        if (!cancelled) {
          setQrError("QR code generate nahi ho paaya.");
        }
      }
    }

    generateQR();

    return () => {
      cancelled = true;
    };
  }, [item?.fileName, item?.id, initialQr, pdfPath]);

  function downloadQR() {
    if (!qr) return;

    const link = document.createElement("a");
    link.href = qr;
    link.download = `${(item?.title || "document")
      .replace(/[^a-zA-Z0-9_-]/g, "_")}_QR.png`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  if (!item) return null;

  return (
    <article className="certificate-card">
      <div className="certificate-card-content">
        <div className="certificate-info">
          <h3>{item.title || "Untitled Document"}</h3>

          <p className="certificate-filename">
            {item.fileName || "PDF Document"}
          </p>

          {item.displayId && (
            <p className="certificate-id">
              ID: {item.displayId}
            </p>
          )}
        </div>

        <div className="certificate-qr">
          {qr ? (
            <img
              src={qr}
              alt={`QR code for ${item.title || "PDF document"}`}
              width="180"
              height="180"
            />
          ) : (
            <div className="qr-placeholder">
              {qrError || "Generating QR..."}
            </div>
          )}
        </div>

        <div className="certificate-actions">
          <a
            href={pdfPath}
            className="view-button"
          >
            View PDF
          </a>

          <button
            type="button"
            className="download-button"
            onClick={downloadQR}
            disabled={!qr}
          >
            Download QR
          </button>

          {typeof onDelete === "function" && (
            <button
              type="button"
              className="delete-button"
              onClick={() => onDelete(item)}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
