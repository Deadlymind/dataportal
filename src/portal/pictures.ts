// Pictures from a folder or from the web: made smaller here in the browser and
// kept as text, so they can travel inside the page. Only the picture itself does:
// where a photo was taken and what a program noted in a drawing stay behind.
import { picture } from "../kit/picture";

export type Picture = {
  name: string;
  /** The picture itself, as a data address. */
  data: string;
  width: number;
  height: number;
};
export type Album = Record<string, Picture>;
export const pictureSizes = { small: 480, medium: 800, large: 1280 } as const;
export type PictureSize = keyof typeof pictureSizes;

const ending = /\.(png|jpe?g|webp|avif|gif|bmp|svg)$/i;
export const isPicture = (file: { name: string; type: string }): boolean => file.type.startsWith("image/") || ending.test(file.name);

/** One way to write a file with its folders: "Images\\Moss%20House.JPG?v=2" is "images/moss house.jpg". */
export function pictureKey(name: string): string {
  // What follows on "?" or "#" belongs to an address, and only there: "Boat #3.jpg" and "Boat #4.jpg" are two files.
  let text = /^(?:https?:)?\/\//i.test(name) ? name.replace(/[?#].*$/, "") : name.replace(/(\.(?:png|jpe?g|webp|avif|gif|bmp|svg))[?#].*$/i, "$1");
  try {
    text = decodeURIComponent(text);
  } catch {}
  return text
    .split(/[\\/]+/)
    .map((part) => part.trim())
    .filter((part) => part && part !== ".")
    .join("/")
    .toLowerCase()
    .normalize("NFC");
}
/** The name of a file without its folders and its ending. */
export const nameIn = (key: string): string => (key.split("/").at(-1) ?? "").replace(ending, "");
export const folderOf = (key: string): string => key.split("/").slice(0, -1).join("/");
/**
 * Finds the file that a cell names, also when the cell leaves out the ending or knows other folders around it.
 * "red/1.jpg" and "blue/1.jpg" are two pictures. A cell that only says "1.jpg" gets neither: none is better than a wrong one.
 */
export function finder(album: Album): (cell: string) => string | undefined {
  const whole = new Map<string, string | null>();
  const bare = new Map<string, string | null>();
  const add = (places: Map<string, string | null>, name: string, key: string, same: boolean) => places.set(name, !places.has(name) ? key : same ? (places.get(name) ?? null) : null);
  for (const key of Object.keys(album)) {
    if (/^https?:/.test(key)) continue;
    const parts = key.split("/");
    for (let at = 0; at < parts.length; at += 1) {
      const end = parts.slice(at).join("/");
      const other = bare.get(end.replace(ending, ""));
      add(whole, end, key, whole.get(end) === key);
      add(bare, end.replace(ending, ""), key, Boolean(other) && folderOf(other ?? "") === folderOf(key));
    }
  }
  // A file with exactly this name comes before one that has it in a folder.
  for (const key of Object.keys(album).reverse()) {
    whole.set(key, key);
    bare.set(key.replace(ending, ""), key);
  }
  return (cell) => {
    const parts = pictureKey(cell).split("/");
    for (let at = 0; at < parts.length; at += 1) {
      const end = parts.slice(at).join("/");
      const found = end ? (whole.get(end) ?? bare.get(end.replace(ending, ""))) : undefined;
      if (found !== undefined) return found ?? undefined;
    }
    return undefined;
  };
}
/** New pictures beside the ones that are there. A file that comes again takes the place of the former one, also when only one of the two knows its folder. */
export function joined(album: Album, added: Album): Album {
  const next: Album = { ...album, ...added };
  const former = new Map<string, string[]>();
  const file = (key: string) => key.split("/").at(-1) ?? "";
  for (const key of Object.keys(album)) if (!Object.hasOwn(added, key)) former.set(file(key), [...(former.get(file(key)) ?? []), key]);
  for (const key of Object.keys(added)) {
    const [one, more] = former.get(file(key)) ?? [];
    if (one && !more && !(folderOf(one) && folderOf(key))) delete next[one];
  }
  return next;
}

const asData = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function decode(file: Blob): Promise<{ image: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (file.type !== "image/svg+xml") {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { image, width: image.width, height: image.height, close: () => image.close() };
  }
  const address = URL.createObjectURL(file);
  const image = new Image();
  image.src = address;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(address);
    throw error;
  }
  return { image, width: image.naturalWidth || 300, height: image.naturalHeight || 300, close: () => URL.revokeObjectURL(address) };
}

const seeThrough = (paint: CanvasRenderingContext2D, width: number, height: number): boolean => {
  const { data } = paint.getImageData(0, 0, width, height);
  for (let at = 3; at < data.length; at += 4 * 7) if (data[at] < 250) return true;
  return false;
};

/** A drawing without the notes of the program it comes from, such as folder names, and without anything but itself. null: it cannot be read. */
export function bareDrawing(source: string): string | null {
  const drawing = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = drawing.documentElement;
  if (root.nodeName.toLowerCase() !== "svg" || drawing.querySelector("parsererror")) return null;
  const walker = drawing.createTreeWalker(drawing, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION);
  const notes: ChildNode[] = [];
  while (walker.nextNode()) notes.push(walker.currentNode as ChildNode);
  for (const note of notes) note.remove();
  drawing.doctype?.remove();
  for (const element of [...drawing.querySelectorAll("*")]) {
    const own = !element.namespaceURI || /^http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xhtml)$/.test(element.namespaceURI);
    if (!own || /^(?:metadata|script|title|desc)$/i.test(element.localName)) {
      element.remove();
      continue;
    }
    for (const { name, localName, namespaceURI, value } of [...element.attributes]) {
      // The attributes of a drawing itself have no namespace. Inkscape, Illustrator and Sketch have their own.
      const foreign = namespaceURI !== null && !/^http:\/\/www\.w3\.org\//.test(namespaceURI);
      const outside = localName === "href" && !/^(?:#|data:)/.test(value.trim());
      if (foreign || outside || /^on/i.test(localName) || /^xmlns:(?!xlink$)/.test(name) || /^data-/.test(name)) element.removeAttribute(name);
    }
  }
  return new XMLSerializer().serializeToString(drawing);
}

/** A moving picture without its comments. null: it is not built the way it should be. */
export function bareGif(bytes: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [];
  const table = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  if (String.fromCharCode(...bytes.subarray(0, 3)) !== "GIF" || bytes.length < 14) return null;
  let at = 13 + table(bytes[10]);
  parts.push(bytes.subarray(0, at));
  /** The end of a chain of small blocks. */
  const chain = (from: number) => {
    let place = from;
    while (place < bytes.length && bytes[place]) place += bytes[place] + 1;
    return place + 1;
  };
  while (at < bytes.length) {
    const start = at;
    if (bytes[at] === 0x3b) return joinedBytes([...parts, bytes.subarray(at, at + 1)]);
    if (bytes[at] === 0x2c) {
      at = chain(at + 11 + table(bytes[at + 9]));
      parts.push(bytes.subarray(start, at));
    } else if (bytes[at] === 0x21) {
      const kind = bytes[at + 1];
      // How long and how often it moves. Comments and the notes of programs are the rest.
      const loops = kind === 0xff && /^(?:NETSCAPE2\.0|ANIMEXTS1\.0)$/.test(String.fromCharCode(...bytes.subarray(at + 3, at + 14)));
      at = chain(at + 2);
      if (kind === 0xf9 || kind === 0x01 || loops) parts.push(bytes.subarray(start, at));
    } else return null;
  }
  // Some programs forget the sign for the end.
  return joinedBytes([...parts, Uint8Array.of(0x3b)]);
}
function joinedBytes(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** A small drawing stays a drawing, and a small moving picture keeps moving. Everything else is painted anew. */
async function asItIs(file: Blob, share: number): Promise<Blob | null> {
  if (file.type === "image/svg+xml" && file.size < 200_000) {
    const drawing = bareDrawing(await file.text());
    return drawing && drawing.length < 80_000 ? new Blob([drawing], { type: file.type }) : null;
  }
  if (file.type === "image/gif" && share === 1 && file.size < 400_000) {
    const bytes = bareGif(new Uint8Array(await file.arrayBuffer()));
    return bytes && new Blob([bytes as Uint8Array<ArrayBuffer>], { type: file.type });
  }
  return null;
}

/** One picture, no longer than `limit` on its longer side. Throws when the browser cannot read it. */
export async function prepare(file: Blob, name: string, limit: number): Promise<Picture> {
  const typed = file.type || !/\.svg$/i.test(name) ? file : new Blob([file], { type: "image/svg+xml" });
  const { image, width, height, close } = await decode(typed);
  try {
    const share = Math.min(1, limit / Math.max(width, height));
    const size = { width: Math.max(1, Math.round(width * share)), height: Math.max(1, Math.round(height * share)) };
    const own = await asItIs(typed, share);
    if (own) return { name, data: await asData(own), ...size };
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const paint = canvas.getContext("2d");
    if (!paint) throw new Error("no canvas");
    paint.imageSmoothingQuality = "high";
    paint.drawImage(image, 0, 0, size.width, size.height);
    let blob = await picture(canvas, "image/webp", 0.82);
    // Safari answers with a PNG, which is far too large for photographs.
    if (blob.type !== "image/webp" && !seeThrough(paint, size.width, size.height)) blob = await picture(canvas, "image/jpeg", 0.82);
    // A few flat colours are smaller without any loss.
    if (typed.type === "image/png" && blob.type !== "image/png") {
      const flat = await picture(canvas, "image/png");
      if (flat.size <= blob.size) blob = flat;
    }
    return { name, data: await asData(blob), ...size };
  } finally {
    close();
  }
}

/** Fetches a picture from its address, when that site lets other pages read it. */
export async function fetchPicture(address: string, limit: number, stop: AbortSignal): Promise<Picture> {
  const response = await fetch(address, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.any([stop, AbortSignal.timeout(20_000)]) });
  if (!response.ok) throw new Error(String(response.status));
  return prepare(await response.blob(), address, limit);
}

const folders = new WeakMap<File, string>();
/** Where a file lies in the folder that was chosen or dropped. */
export const pathOf = (file: File): string => folders.get(file) ?? (file.webkitRelativePath || file.name);

/** All files of a drop, also those inside folders. What cannot be read is left out. Must be called while the drop is being handled. */
export async function filesIn(transfer: DataTransfer): Promise<File[]> {
  const entries = [...transfer.items].flatMap((item) => item.webkitGetAsEntry?.() ?? []);
  if (!entries.length) return [...transfer.files];
  const read = async (entry: FileSystemEntry): Promise<File[]> => {
    if (entry.isFile)
      return new Promise<File[]>((resolve) => {
        (entry as FileSystemFileEntry).file(
          (file) => {
            folders.set(file, entry.fullPath.replace(/^\//, ""));
            resolve([file]);
          },
          () => resolve([]),
        );
      });
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const all: File[] = [];
    for (;;) {
      // A folder comes in portions of a hundred.
      const portion = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
      if (!portion.length) return all;
      for (const one of portion) all.push(...(await read(one)));
      if (all.length > 5000) return all;
    }
  };
  return (await Promise.all(entries.map(read))).flat();
}
/** Whether a drop carries a folder. Asked before the files themselves can be seen. */
export const hasFolder = (transfer: DataTransfer): boolean => [...transfer.items].some((item) => item.webkitGetAsEntry?.()?.isDirectory);
