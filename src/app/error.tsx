"use client";
import { removeKey } from "@/kit";
import { asideOf } from "@/kit/keep";
import "@/site/pages.css";

export default function ErrorPage({ reset }: { reset: () => void }) {
  // Work that cannot be shown would come back with every visit. It can be left behind here.
  const startAfresh = async () => {
    await Promise.all(["editor", asideOf("editor")].map((key) => removeKey(key).catch(() => undefined)));
    location.reload();
  };
  return (
    <section className="lost">
      <div>
        <h1>We couldn’t display this workspace.</h1>
        <p>Try again, or reopen it with a smaller file.</p>
        <div className="doing">
          <button type="button" className="btn main" onClick={reset}>
            Try again
          </button>
          <button type="button" className="btn" onClick={() => void startAfresh()}>
            Start with the sample
          </button>
        </div>
      </div>
      <div className="empty-drawer" aria-hidden="true" />
    </section>
  );
}
