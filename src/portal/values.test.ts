import { expect, it } from "vitest";
import { profileOf, readDate, readDates, readNumbers } from "./values";

const day = (year: number, month: number, date: number) => Date.UTC(year, month - 1, date) / 864e5;

it("reads numbers in the habits of many countries", () => {
  expect(readNumbers(["1,234.50", "99.00"])?.values).toEqual([1234.5, 99]);
  expect(readNumbers(["1.234,50", "99,00"])?.values).toEqual([1234.5, 99]);
  expect(readNumbers(["1 234,5", "2 000,0"])?.values).toEqual([1234.5, 2000]);
  expect(readNumbers(["1'234.50", "7.25"])?.values).toEqual([1234.5, 7.25]);
  expect(readNumbers(["12,34,567", "1,000"])?.values).toEqual([1234567, 1000]);
  // Alone, 1.234 is a decimal in English and a thousand in German.
  expect(readNumbers(["1.234", "5.678"], "en")?.values).toEqual([1.234, 5.678]);
  expect(readNumbers(["1.234", "5.678"], "de")?.values).toEqual([1234, 5678]);
  // One cell that can only be meant one way settles it for the column.
  expect(readNumbers(["1.234", "12.5"], "de")?.values).toEqual([1.234, 12.5]);
});

it("keeps units, signs and gaps", () => {
  const lengths = readNumbers(["92 cm", "24 cm", "", "108 cm"]);
  expect(lengths).toMatchObject({ values: [92, 24, null, 108], after: "cm", before: "", plain: false });
  expect(readNumbers(["€3.50", "€12"])).toMatchObject({ values: [3.5, 12], before: "€", step: 0.01 });
  expect(readNumbers(["-4", "−5", "(6)", "+7"])?.values).toEqual([-4, -5, -6, 7]);
  expect(readNumbers(["1893", "2024"])).toMatchObject({ plain: true, step: 1 });
  // Fine decimals keep their full length, and 10 ** -4 would not be exactly this step.
  expect(readNumbers(["51.507351", "-0.127758"])).toMatchObject({ values: [51.507351, -0.127758], step: 0.000001 });
  expect(readNumbers(["0.0021", "0.0104"])).toMatchObject({ step: 0.0001 });
});

it("does not take codes, phone numbers and names for amounts", () => {
  expect(readNumbers(["0451", "0452"])).toBeNull();
  expect(readNumbers(["3A", "4B", "5C", "6D", "7E", "8F"])).toBeNull();
  expect(readNumbers(["Tram 9", "Tram 10"])).toBeNull();
  expect(readNumbers(["", ""])).toBeNull();
  expect(readNumbers(["01 23 45 67", "02 34 56 78"])).toBeNull();
});

it("reads dates of every shape", () => {
  for (const text of ["2024-03-01", "2024/3/1", "2024-03-01T10:30:00Z", "1 March 2024", "March 1, 2024", "Fri, 1 Mar 2024", "1. März 2024", "1 de marzo de 2024", "1er mars 2024", "2024年3月1日", "1 марта 2024 г."]) expect(readDate(text, "dmy")).toBe(day(2024, 3, 1));
  expect(readDate("Mar 2024", "dmy")).toBe(day(2024, 3, 1));
  expect(readDate("31/02/2024", "dmy")).toBeNull();
  expect(readDate("Room 12, floor 3", "dmy")).toBeNull();
  expect(readDate("May contain nuts", "dmy")).toBeNull();
});

it("lets the whole column decide whether the day or the month comes first", () => {
  expect(readDates(["03/04/2024", "25/12/2024"])).toMatchObject({ order: "dmy", unsure: false, values: [day(2024, 4, 3), day(2024, 12, 25)] });
  expect(readDates(["03/04/2024", "12/25/2024"])).toMatchObject({ order: "mdy", values: [day(2024, 3, 4), day(2024, 12, 25)] });
  expect(readDates(["03.04.24", "05.06.24"])).toMatchObject({ order: "dmy", unsure: false });
  expect(readDates(["03/04/2024", "05/06/2024"], undefined, "mdy")).toMatchObject({ order: "mdy", unsure: true, values: [day(2024, 3, 4), day(2024, 5, 6)] });
  expect(readDates(["a", "b", "2024-01-01"])).toBeNull();
});

it("tells what a column is about", () => {
  expect(profileOf(["a.png", "folder/b.JPG", "c.webp"], "en").kind).toBe("picture");
  expect(profileOf(["ann@example.com", "bo@example.org"], "en").kind).toBe("mail");
  expect(profileOf(["+44 20 7946 0000", "(020) 7946-0001"], "en").kind).toBe("phone");
  expect(profileOf(["", ""], "en").kind).toBe("empty");
  const colours = ["Red, White", "Blue", "Red", "White, Blue", "Blue, Red", "White", "Red, Blue", "White"];
  expect(profileOf(colours, "en")).toMatchObject({ kind: "text", split: "," });
  expect(profileOf(["red, white", "blue", "grey, white", "black", "red, blue", "green"], "en").split).toBe(",");
  expect(profileOf(["Mill Lane 4, back door", "High Street 9, first floor", "Quay 1, left"], "en").split).toBe("");
});
