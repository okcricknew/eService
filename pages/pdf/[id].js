import Head from "next/head";

export async function getServerSideProps(context) {
  const { id } = context.params;

  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,150}$/.test(id)
  ) {
    return { notFound: true };
  }

  try {
    const { adminDb } = await import("../../lib/firebaseAdmin");

    const snapshot = await adminDb
      .collection("documents")
      .doc(id)
      .get();

    if (!snapshot.exists) {
      return { notFound: true };
    }

    const data = snapshot.data();

    if (!data || typeof data.downloadURL !== "string") {
      return { notFound: true };
    }

    let isValidURL = false;

    try {
      const parsedURL = new URL(data.downloadURL);

      // Support new Cloudinary PDF URLs.
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

      const isCloudinaryURL =
        parsedURL.protocol === "https:" &&
        parsedURL.hostname === "res.cloudinary.com" &&
        cloudName &&
        parsedURL.pathname.startsWith(
          `/${cloudName}/raw/upload/`
        );

      // Support previously uploaded Firebase Storage PDFs.
      const isFirebaseURL =
        parsedURL.protocol === "https:" &&
        parsedURL.hostname ===
          "firebasestorage.googleapis.com";

      isValidURL = Boolean(
        isCloudinaryURL || isFirebaseURL
      );
    } catch {
      isValidURL = false;
    }

    if (!isValidURL) {
      return { notFound: true };
    }

    return {
      props: {
        document: {
          id,
          title: data.title || "PDF Document",
          fileName: data.fileName || "document.pdf",
          downloadURL: data.downloadURL,
        },
      },
    };
  } catch (error) {
    console.error("PDF viewer SSR error:", error);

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
            target="_blank"
            rel="noopener noreferrer"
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
