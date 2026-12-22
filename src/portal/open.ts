// Opens a table in a worker and gives up on an earlier one that is still being read.
import { type Opened, type Order, readTable } from "./open.shared";
import { DataError } from "./table";

export { type Opened, tableFiles } from "./open.shared";
let running: { stop: () => void } | undefined;
/** Gives up on the table that is being read at the moment. */
export const stopOpening = (): void => running?.stop();

/** Resolves with null when it was stopped, or when another table was asked for in the meantime. */
export function openTable(order: Order): Promise<Opened | null> {
  stopOpening();
  return new Promise((resolve, reject) => {
    let worker: Worker | undefined;
    const finish = () => {
      worker?.terminate();
      if (running === mine) running = undefined;
    };
    const mine = {
      stop() {
        finish();
        resolve(null);
      },
    };
    running = mine;
    /** The page can do it too, if the worker does not start. */
    const here = () => void readTable(order).then(resolve, reject).finally(finish);
    try {
      worker = new Worker(new URL("./open.worker.ts", import.meta.url), { type: "module" });
    } catch {
      return here();
    }
    worker.onmessage = ({ data }: MessageEvent<{ opened?: Opened; failed?: string }>) => {
      finish();
      if (data.opened) resolve(data.opened);
      else reject(new DataError(data.failed || "Could not read this data. Try a UTF-8 CSV file."));
    };
    worker.onerror = () => {
      worker?.terminate();
      here();
    };
    worker.postMessage(order);
  });
}
