import "@/site/pages.css";

export const metadata = { title: { absolute: "Page not found · DataPortal" }, robots: { index: false } };

export default function NotFound() {
  return (
    <section className="lost">
      <div>
        <h1>Page not found</h1>
        <p>This drawer is empty. The page may have moved, or the address has a typing mistake.</p>
        <div className="doing">
          <a href="/editor/" className="btn main">
            Open editor
          </a>
          <a href="/" className="btn">
            Home
          </a>
        </div>
      </div>
      <div className="empty-drawer" aria-hidden="true">
        <span translate="no">404</span>
      </div>
    </section>
  );
}
