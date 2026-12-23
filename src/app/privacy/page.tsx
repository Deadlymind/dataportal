import { DesignNote } from "@/design/DesignSwitch";
import { KeptHere } from "@/site/kept-here";
import { pageMetadata } from "@/site/product";
import "@/site/pages.css";

export const metadata = pageMetadata("/privacy/", "Privacy");

export default function Privacy() {
  return (
    <article className="read">
      <h1>Privacy</h1>
      <section className="chapter">
        <h2>Files stay on your device</h2>
        <div>
          <p>Your files are processed in this tab.</p>
          <p>There is no account, no upload and no counting of visitors. The web server only sees that this site was opened.</p>
          <DesignNote />
        </div>
      </section>
      <section className="chapter">
        <h2>What this browser keeps</h2>
        <div>
          <p>The table you are working on, with its settings and pictures, stays in the storage of this browser so that you find it again. So do the last table before it, your language and the theme. Nobody else can read them, but anyone who uses this browser can.</p>
          <KeptHere />
        </div>
      </section>
      <section className="chapter">
        <h2>The page you download</h2>
        <div>
          <p>It loads nothing, sends nothing and says so in a rule that browsers enforce. A visitor’s shortlist stays in the visitor’s browser.</p>
          <p>Your pictures are written anew for it, without the notes that a camera leaves in them, such as the place and the time.</p>
          <p>There is one exception, and you decide about it: pictures that you leave at their web address are fetched from there, and that site sees who looks at them.</p>
        </div>
      </section>
      <section className="chapter">
        <h2>Before you share it</h2>
        <div>
          <p>Look through the finished page once. Everything on it can be read by anyone who gets the file, also names and remarks that only you were meant to see.</p>
          <p>A draft is no backup: clearing the browser takes it away. Keep your spreadsheet, and the page you downloaded.</p>
        </div>
      </section>
    </article>
  );
}
