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
  const routeValue = context.params.pdfName;

  if (typeof routeValue !== "string") {
    return { notFound: true };
  }

  try {
    let data = null;

    // New QR links use the unique document ID at the root URL: /uniqueId.
    // Existing filename-based links continue to work unchanged.
    if (/^[a-zA-Z0-9-]{1,150}$/.test(routeValue)) {
      const documentSnapshot = await adminDb
        .collection("documents")
        .doc(routeValue)
        .get();

      if (documentSnapshot.exists) {
        // Unique QR URLs download the PDF directly without rendering the viewer.
        return {
          redirect: {
            destination: `/api/pdf/${encodeURIComponent(routeValue)}?download=1`,
            permanent: false,
          },
        };
      }
    } else if (/^[a-zA-Z0-9._-]{1,120}\.pdf$/i.test(routeValue)) {
      const snapshot = await adminDb
        .collection("documents")
        .where("fileName", "==", routeValue)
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

      data = matchingDocuments[0];
    } else {
      return { notFound: true };
    }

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
          fileName: data.fileName || "document.pdf",
          downloadURL: data.downloadURL,
        },
      },
    };
  } catch (error) {
    console.error("PDF viewer error:", error);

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
