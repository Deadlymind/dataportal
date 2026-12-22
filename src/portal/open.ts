// Opens a table in a worker and gives up on an earlier one that is still being read.
import { type Opened, type Order, readTable } from "./open.shared";
import { DataError } from "./table";

export { type Opened, tableFiles } from "./open.shared";
let running: { stop: () => void } | undefined;

/** Resolves with null when another table was asked for in the meantime. */
export function openTable(order: Order): Promise<Opened | null> {
  running?.stop();
  let worker: Worker;
  try {
    worker = new Worker(new URL("./open.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return readTable(order);
  }
  return new Promise((resolve, reject) => {
    const finish = () => {
      worker.terminate();
      if (running === mine) running = undefined;
    };
    const mine = {
      stop() {
        finish();
        resolve(null);
      },
    };
    running = mine;
    worker.onmessage = ({ data }: MessageEvent<{ opened?: Opened; failed?: string }>) => {
      finish();
      if (data.opened) resolve(data.opened);
      else reject(new DataError(data.failed || "Could not read this data. Try a UTF-8 CSV file."));
    };
    worker.onerror = () => {
      finish();
      // The worker itself did not start, for example without a connection. The page can do it too.
      readTable(order).then(resolve, reject);
    };
    worker.postMessage(order);
  });
}
