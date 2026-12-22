/** Prints the finished page from a frame nobody sees, so the editor around it stays off the paper. */
export function printPage(html: string, address: string): Promise<void> {
  const link = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const frame = document.createElement("iframe");
  frame.title = "";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;inset-block-start:-9999px;inset-inline-start:0;width:1024px;height:1400px;border:0;visibility:hidden";
  const leave = () => {
    frame.remove();
    URL.revokeObjectURL(link);
  };
  return new Promise((resolve, reject) => {
    frame.onerror = () => {
      leave();
      reject(new Error("not loaded"));
    };
    frame.onload = async () => {
      const paper = frame.contentWindow;
      if (!paper) return reject(new Error("no window"));
      try {
        // Letters and pictures first: a print does not wait for them.
        const pictures = [...paper.document.images];
        for (const picture of pictures) picture.loading = "eager";
        const ready = Promise.all([paper.document.fonts.ready, ...pictures.map((picture) => picture.decode().catch(() => undefined))]);
        await Promise.race([ready, new Promise((late) => setTimeout(late, 5000))]);
        paper.addEventListener("afterprint", () => setTimeout(leave, 500), { once: true });
        paper.focus();
        paper.print();
        // A browser that never says it has finished is given a minute.
        setTimeout(leave, 60_000);
        resolve();
      } catch (error) {
        leave();
        reject(error instanceof Error ? error : new Error("not printed"));
      }
    };
    frame.src = link + address;
    document.body.append(frame);
  });
}
