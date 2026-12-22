// What the home page hands to the editor: the collection as the visitor left
// it with the view they were looking at, or a file they picked there.
import { readKey, removeKey, writeKey } from "@/kit";
import type { Sheet } from "@/portal/types";

export type Handover = {
  /** Only when a cell was changed. Otherwise the editor starts with the sample in its own language. */
  sheet?: Sheet;
  /** The search and filters, as an address of the finished page. */
  address: string;
};
const parcel = "dataportal.handover";
const luggage = "handover-file";

export function handOver(what: Handover): void {
  try {
    sessionStorage.setItem(parcel, JSON.stringify(what));
  } catch {
    // Without storage the editor opens with its own sample.
  }
}
/** Takes the parcel out of the storage, once. */
export function takeOver(): Handover | undefined {
  try {
    const text = sessionStorage.getItem(parcel);
    if (!text) return undefined;
    sessionStorage.removeItem(parcel);
    const { sheet, address } = JSON.parse(text) as Partial<Handover>;
    const whole = sheet && Array.isArray(sheet.headers) && Array.isArray(sheet.rows) && sheet.rows.length > 0 && sheet.rows.every((row) => Array.isArray(row) && row.length === sheet.headers.length);
    return { address: String(address ?? ""), ...(whole ? { sheet: { headers: sheet.headers.map(String), rows: sheet.rows.map((row) => row.map(String)) } } : {}) };
  } catch {
    return undefined;
  }
}

/** Files are too large for that. They wait in the database of this browser for the few seconds it takes. */
export async function handOverFile(file: File): Promise<void> {
  await writeKey(luggage, { file, at: Date.now() });
}
export async function takeOverFile(): Promise<File | undefined> {
  const found = await readKey<{ file: File; at: number }>(luggage).catch(() => undefined);
  if (!found) return undefined;
  await removeKey(luggage).catch(() => undefined);
  return Date.now() - found.at < 120_000 && found.file instanceof File ? found.file : undefined;
}
