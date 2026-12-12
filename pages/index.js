import Head from "next/head";
import Link from "next/link";

export default function Home() {
  return (
    <>
      <Head>
        <title>eDistrict Odisha</title>
        <meta
          name="description"
          content="eDistrict Odisha citizen services and certificate information."
        />
        <meta name="robots" content="index, follow" />
      </Head>

      <main className="home-page">
        <header className="home-header">
          <div className="home-brand">
            <span className="home-brand-mark">e</span>
            <div>
              <strong>eDistrictsOdisha.In</strong>
              <span>Odisha's Digital Service</span>
            </div>
          </div>

          <Link href="/admin/login" className="home-login-button">
            Login
          </Link>
        </header>

        <section className="home-reference-section">
          <img
            src="/homepage-reference.jpg"
            alt="eDistrict Government of Odisha portal and e-Certificate services"
            className="home-reference-image"
            fetchPriority="high"
          />
        </section>

        <footer className="home-footer">
          eDistricts Odisha
        </footer>
      </main>
    </>
  );
}
