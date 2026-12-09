import Head from "next/head";

export async function getServerSideProps(context) {
  const { id } = context.params;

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

    if (!data?.downloadURL) {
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
        <a href="/admin">Go to Admin</a>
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
          />
        </section>

        <footer className="footer">
          PDF QR Platform
        </footer>
      </main>
    </>
  );
}
