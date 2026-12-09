import Link from "next/link";
import { adminDb } from "../../lib/firebaseAdmin";

export async function getServerSideProps({ params }) {
  try {
    const snapshot = await adminDb.collection("documents").doc(String(params.id)).get();
    if (!snapshot.exists) return { notFound: true };
    const data = snapshot.data();
    return {
      props: {
        item: {
          id: snapshot.id,
          title: data.title || "",
          fileName: data.fileName || "document.pdf",
          downloadURL: data.downloadURL || "",
        },
      },
    };
  } catch (error) {
    console.error("SSR PDF page error:", error);
    return { notFound: true };
  }
}

export default function PdfView({ item }) {
  return (
    <main className="pdf-page">
      <header className="pdf-toolbar">
        <div><h1>{item.title}</h1><p>{item.fileName}</p></div>
        <a className="primary-button small-button" href={item.downloadURL} target="_blank" rel="noreferrer" download={item.fileName}>Download PDF</a>
      </header>
      <div className="pdf-frame-wrap">
        <iframe className="pdf-frame" src={`${item.downloadURL}#toolbar=1&navpanes=0`} title={item.title} />
      </div>
      <p className="pdf-back"><Link href="/">Back to all certificates</Link></p>
    </main>
  );
}
