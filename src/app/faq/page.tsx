import { pageMetadata } from "@/site/product";
import "@/site/pages.css";

export const metadata = pageMetadata("/faq/", "FAQ");

const questions = [
  ["Can visitors find the columns I hid?", "No. Hidden columns and rows you do not publish are left out when the file is written. Everything else in the file can be read by anyone who has it, so look through it once before you share it."],
  ["Does filtering remove rows from the download?", "No. Filters in the preview only change what you see. Which rows go into the file is decided under “Publish rows”, in the drawer “Data” of the editor."],
  ["How do I put the page on my website?", "Upload the file to any web space and link to it. To show it inside another page, put it into a frame there. It needs no server, no database and no plugin."],
  ["Does the page work without a connection?", "Yes. Data, pictures, letters and search are inside the file. Only pictures that you left at their web address need a connection."],
  ["Can I change the page later?", "Yes. The editor remembers your last table on this device. Change it there, or open the next version of the spreadsheet, and download the page again."],
  ["What does a visitor’s shortlist do?", "It collects entries in the visitor’s own browser. From there it can be printed, copied as text or, if your page is on the web, sent as a link. You do not see it."],
  ["How large can a table be?", "Up to 10,000 rows, 80 columns and 300,000 cells, in a file of up to 8 MB. The size of the finished page stands on the download button. Mostly it is the pictures that count."],
  ["Where are my files processed?", "Your files are processed in this tab."],
] as const;

export default function Faq() {
  return (
    <article className="read">
      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: questions.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
        })}
      </script>
      <h1>FAQ</h1>
      <div className="asked">
        {questions.map(([question, answer], index) => (
          <details key={question} open={index === 0}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </article>
  );
}
