// Pictures from a folder or from the web: made smaller here in the browser and
// kept as text, so they can travel inside the page.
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

/** "Images\\Moss%20House.JPG?v=2" and "moss house.jpg" are the same file. */
export function pictureKey(name: string): string {
  let text = name.replace(/[?#].*$/, "");
  try {
    text = decodeURIComponent(text);
  } catch {}
  return (text.split(/[\\/]/).at(-1) ?? "").trim().toLowerCase().normalize("NFC");
}
/** Finds the file that a cell names, also when the cell leaves out the ending. */
export function finder(album: Album): (cell: string) => string | undefined {
  const bare = new Map<string, string>();
  for (const key of Object.keys(album)) if (!bare.has(key.replace(ending, ""))) bare.set(key.replace(ending, ""), key);
  return (cell) => {
    const key = pictureKey(cell);
    return Object.hasOwn(album, key) ? key : bare.get(key.replace(ending, ""));
  };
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
const encode = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));

/** One picture, no longer than `limit` on its longer side. Throws when the browser cannot read it. */
export async function prepare(file: Blob, name: string, limit: number): Promise<Picture> {
  const typed = file.type || !/\.svg$/i.test(name) ? file : new Blob([file], { type: "image/svg+xml" });
  const { image, width, height, close } = await decode(typed);
  try {
    const share = Math.min(1, limit / Math.max(width, height));
    const size = { width: Math.max(1, Math.round(width * share)), height: Math.max(1, Math.round(height * share)) };
    // A small drawing stays a drawing, and a small moving picture keeps moving.
    if ((typed.type === "image/svg+xml" && typed.size < 80_000) || (typed.type === "image/gif" && share === 1 && typed.size < 400_000)) return { name, data: await asData(typed), ...size };
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const paint = canvas.getContext("2d");
    if (!paint) throw new Error("no canvas");
    paint.imageSmoothingQuality = "high";
    paint.drawImage(image, 0, 0, size.width, size.height);
    let blob = await encode(canvas, "image/webp");
    // Safari answers with a PNG, which is far too large for photographs.
    if (blob?.type !== "image/webp") blob = await encode(canvas, seeThrough(paint, size.width, size.height) ? "image/png" : "image/jpeg");
    if (!blob) throw new Error("not encoded");
    const smaller = share === 1 && typed.size <= blob.size && /^image\/(png|jpeg|webp|avif)$/.test(typed.type) ? typed : blob;
    return { name, data: await asData(smaller), ...size };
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

/** All files of a drop, also those inside folders. What cannot be read is left out. Must be called while the drop is being handled. */
export async function filesIn(transfer: DataTransfer): Promise<File[]> {
  const entries = [...transfer.items].flatMap((item) => item.webkitGetAsEntry?.() ?? []);
  if (!entries.length) return [...transfer.files];
  const read = async (entry: FileSystemEntry): Promise<File[]> => {
    if (entry.isFile)
      return new Promise<File[]>((resolve) => {
        (entry as FileSystemFileEntry).file(
          (file) => resolve([file]),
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
