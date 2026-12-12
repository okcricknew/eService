import Head from "next/head";
import { adminDb } from "../lib/firebaseAdmin";

function isAllowedPDFURL(value) {
  try {
    const parsed = new URL(value);

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

    const isCloudinary =
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      cloudName &&
      parsed.pathname.startsWith(
        `/${cloudName}/raw/upload/`
      );

    const isFirebase =
      parsed.protocol === "https:" &&
      parsed.hostname === "firebasestorage.googleapis.com";

    return Boolean(isCloudinary || isFirebase);
  } catch {
    return false;
  }
}

export async function getServerSideProps(context) {
  const pdfName = context.params.pdfName;

  if (
    typeof pdfName !== "string" ||
    !/^[a-zA-Z0-9._-]{1,120}\.pdf$/i.test(pdfName)
  ) {
    return { notFound: true };
  }

  try {
    const snapshot = await adminDb
      .collection("documents")
      .where("fileName", "==", pdfName)
      .limit(10)
      .get();

    if (snapshot.empty) {
      return { notFound: true };
    }

    // If filenames are duplicated, select the newest document.
    const matchingDocuments = snapshot.docs
      .map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }))
      .sort((a, b) => {
        const dateA = a.createdAt?.toDate
          ? a.createdAt.toDate().getTime()
          : 0;

        const dateB = b.createdAt?.toDate
          ? b.createdAt.toDate().getTime()
          : 0;

        return dateB - dateA;
      });

    const data = matchingDocuments[0];

    if (
      !data ||
      typeof data.downloadURL !== "string" ||
      !isAllowedPDFURL(data.downloadURL)
    ) {
      return { notFound: true };
    }

    return {
      props: {
        document: {
          title: data.title || "PDF Document",
          fileName: data.fileName || pdfName,
          downloadURL: data.downloadURL,
        },
      },
    };
  } catch (error) {
    console.error("PDF filename viewer error:", error);

    return {
      props: {
        document: null,
        loadError: true,
      },
    };
  }
}

export default function PDFViewer({ document, loadError }) {
  if (loadError || !document) {
    return (
      <main className="pdf-error-page">
        <h1>PDF Not Available</h1>
        <p>
          PDF load nahi ho paayi. Please baad mein dobara try karein.
        </p>
        <a href="/">Go to Home</a>
      </main>
    );
  }

  return (
    <>
      <Head>
        <title>{document.title} | PDF QR Platform</title>

        <meta
          name="description"
          content={`View and download ${document.title}`}
        />

        <meta name="robots" content="index, follow" />
      </Head>

      <main className="pdf-viewer-page">
        <header className="pdf-viewer-header">
          <div className="pdf-viewer-title">
            <h1>{document.title}</h1>
            <p>{document.fileName}</p>
          </div>

          <a
            href={document.downloadURL}
            className="primary-button"
          >
            Open PDF
          </a>

          <a
            href={document.downloadURL}
            download={document.fileName}
            className="download-button"
          >
            Download PDF
          </a>
        </header>

        <section className="pdf-frame-container">
          <iframe
            src={document.downloadURL}
            title={document.title}
            className="pdf-frame"
            loading="eager"
          />
        </section>

        <footer className="footer">
          PDF QR Platform
        </footer>
      </main>
    </>
  );
          }
