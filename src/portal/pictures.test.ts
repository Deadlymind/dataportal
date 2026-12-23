import { expect, it } from "vitest";
import { ranges } from "./letters";
import { type Album, bareGif, finder, joined, pictureKey } from "./pictures";

const album = (...names: string[]): Album => Object.fromEntries(names.map((name) => [pictureKey(name), { name, data: name, width: 1, height: 1 }]));

it("finds pictures by name, however the table writes it", () => {
  expect(pictureKey("Images\\Moss%20House.JPG?v=2")).toBe("images/moss house.jpg");
  const find = finder(album("Moss House.jpg", "pine.png"));
  expect(find("photos/Moss House.jpg")).toBe("moss house.jpg");
  expect(find("Moss House")).toBe("moss house.jpg");
  expect(find("https://example.com/a/PINE.PNG")).toBe("pine.png");
  expect(find("100%.png")).toBeUndefined();
  expect(find("constructor")).toBeUndefined();
  expect(find("")).toBeUndefined();
});

it("tells two files apart that only differ behind a # or by their folder", () => {
  expect(pictureKey("Boat #3.jpg")).not.toBe(pictureKey("Boat #4.jpg"));
  expect(pictureKey("https://example.org/a/boat.jpg?w=300#top")).toBe("https:/example.org/a/boat.jpg");
  const find = finder(album("photos/red/1.jpg", "photos/blue/1.jpg", "photos/red/2.jpg"));
  expect(find("red/1.jpg")).toBe("photos/red/1.jpg");
  expect(find("blue/1")).toBe("photos/blue/1.jpg");
  expect(find("C:\\Boats\\photos\\blue\\1.JPG")).toBe("photos/blue/1.jpg");
  expect(find("2.jpg")).toBe("photos/red/2.jpg");
  // Two files fit, and nobody can say which one is meant. No picture is better than a wrong one.
  expect(find("1.jpg")).toBeUndefined();
  expect(find("green/1.jpg")).toBeUndefined();
});

it("puts a file that comes again in the place of the former one", () => {
  expect(Object.keys(joined(album("1.jpg", "2.jpg"), album("red/1.jpg", "blue/1.jpg")))).toEqual(["2.jpg", "red/1.jpg", "blue/1.jpg"]);
  expect(Object.keys(joined(album("red/1.jpg"), album("1.jpg")))).toEqual(["1.jpg"]);
  // Which of the two it replaces is not known.
  expect(Object.keys(joined(album("red/1.jpg", "blue/1.jpg"), album("1.jpg")))).toHaveLength(3);
});

it("takes the comments out of a moving picture and leaves the movement in", () => {
  const letters = (text: string) => [...text].map((sign) => sign.charCodeAt(0));
  const head = [...letters("GIF89a"), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255];
  const loop = [0x21, 0xff, 11, ...letters("NETSCAPE2.0"), 3, 1, 0, 0, 0];
  const comment = [0x21, 0xfe, 9, ...letters("Ida’s home".replace("’", "")), 0];
  const notes = [0x21, 0xff, 11, ...letters("XMP DataXMP"), 4, ...letters("home"), 0];
  const frame = [0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
  const clean = bareGif(Uint8Array.from([...head, ...loop, ...comment, ...notes, ...frame, ...frame, 0x3b]));
  expect([...(clean ?? [])]).toEqual([...head, ...loop, ...frame, ...frame, 0x3b]);
  // Without the sign for the end, as some programs write it
  expect([...(bareGif(Uint8Array.from([...head, ...frame])) ?? [])]).toEqual([...head, ...frame, 0x3b]);
  expect(bareGif(Uint8Array.from(letters("GIF, but only by its name")))).toBeNull();
});

it("reads the alphabets of a font", () => {
  expect(ranges("U+0-FF, U+131, U+4??")).toEqual([
    [0, 255],
    [0x131, 0x131],
    [0x400, 0x4ff],
  ]);
});
