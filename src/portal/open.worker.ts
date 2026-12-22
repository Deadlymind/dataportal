// Reads tables away from the page, so a large workbook never freezes it.
import { type Order, readTable } from "./open.shared";
import { DataError } from "./table";

self.onmessage = async ({ data }: MessageEvent<Order>) => {
  try {
    self.postMessage({ opened: await readTable(data) });
  } catch (error) {
    self.postMessage({ failed: error instanceof DataError ? error.message : "" });
  }
};
