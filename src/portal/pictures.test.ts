import { expect, it } from "vitest";
import { ranges } from "./letters";
import { finder, pictureKey } from "./pictures";

it("finds pictures by name, however the table writes it", () => {
  expect(pictureKey("Images\\Moss%20House.JPG?v=2")).toBe("moss house.jpg");
  const find = finder({ "moss house.jpg": { name: "Moss House.jpg", data: "one", width: 1, height: 1 }, "pine.png": { name: "pine.png", data: "two", width: 1, height: 1 } });
  expect(find("photos/Moss House.jpg")).toBe("moss house.jpg");
  expect(find("Moss House")).toBe("moss house.jpg");
  expect(find("https://example.com/a/PINE.PNG")).toBe("pine.png");
  expect(find("100%.png")).toBeUndefined();
  expect(find("constructor")).toBeUndefined();
});

it("reads the alphabets of a font", () => {
  expect(ranges("U+0-FF, U+131, U+4??")).toEqual([
    [0, 255],
    [0x131, 0x131],
    [0x400, 0x4ff],
  ]);
});
