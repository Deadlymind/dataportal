import { expect, it } from "vitest";
import { alike, profileOf, readDate, readDates, readNumbers } from "./values";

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

it("knows that an amount of money has no three decimals", () => {
  for (const language of ["en", "fr", "de"]) {
    expect(readNumbers(["12.000 €", "8.500 €", "950 €"], language)).toMatchObject({ values: [12000, 8500, 950], unsure: "" });
    expect(readNumbers(["$1,200", "$950", "$10,500"], language)).toMatchObject({ values: [1200, 950, 10500], unsure: "" });
  }
  // Apart from dinars, which have a thousand parts.
  expect(readNumbers(["1.250 KWD", "0.750 KWD"], "en")?.values).toEqual([1.25, 0.75]);
});

it("asks when a number can be meant in two ways, and does what the answer says", () => {
  const weights = ["1.250 kg", "2.500 kg"];
  expect(readNumbers(weights, "en")).toMatchObject({ values: [1.25, 2.5], decimal: ".", unsure: "1.250" });
  expect(readNumbers(weights, "de")).toMatchObject({ values: [1250, 2500], decimal: ",", unsure: "1.250" });
  expect(readNumbers(weights, "de", { decimal: "." })?.values).toEqual([1.25, 2.5]);
  expect(readNumbers(weights, "en", { decimal: "," })?.values).toEqual([1250, 2500]);
  // A cell that can only be meant one way answers it.
  expect(readNumbers(["1.250 kg", "2.75 kg"], "de")).toMatchObject({ values: [1.25, 2.75], unsure: "" });
});

it("turns units of one kind into the smallest and refuses to compare different things", () => {
  expect(readNumbers(["5 km", "300 m", "12 km", "800 m"])).toMatchObject({ values: [5000, 300, 12000, 800], after: "m" });
  expect(readNumbers(["1.5 kg", "800 g", "2 kg", "250 g"])).toMatchObject({ values: [1500, 800, 2000, 250], after: "g" });
  expect(readNumbers(["$5", "€7", "$9", "€2"])).toBeNull();
  expect(readNumbers(["5 kg", "3 €", "7 kg", "8 €"], "en", { sure: true })).toBeNull();
  // One and many are the same unit in two forms.
  expect(readNumbers(["5 stars", "2 stars", "1 star"])).toMatchObject({ values: [5, 2, 1] });
});

it("believes the numbers of a workbook more than its texts", () => {
  expect(readNumbers(["1.234", "12", "3.5"], "de", { known: [1.234, 12, 3.5] })).toMatchObject({ values: [1.234, 12, 3.5], unsure: "" });
  // A cell without a number of its own is read from its text.
  expect(readNumbers(["1,5", "2,5", "3,5"], "de", { known: [1.5, null, 3.5] })?.values).toEqual([1.5, 2.5, 3.5]);
});

it("tells the same amount in two notations from another amount", () => {
  const cell = (text: string, amount: number | null = null, day: number | null = null) => ({ text, amount, day });
  expect(alike(cell("1,234.50 €"), cell("1.234,50 €", 1234.5))).toBe(true);
  expect(alike(cell("12.5", 12.5), cell("12.50", 12.5))).toBe(true);
  expect(alike(cell("€5", 5), cell("$5", 5))).toBe(false);
  expect(alike(cell("1.250"), cell("1250"))).toBe(false);
  expect(alike(cell("12", 12), cell(""))).toBe(false);
  expect(alike(cell("15.03.2024", null, day(2024, 3, 15)), cell("2024-03-15"))).toBe(true);
  expect(alike(cell("15.03.2024", null, day(2024, 3, 15)), cell("16.03.24", null, day(2024, 3, 16)))).toBe(false);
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
  // One leading zero is enough to tell. Only when somebody asks for amounts they are taken for some.
  expect(readNumbers(["00123", "12345", "23456", "34567"])).toBeNull();
  expect(readNumbers(["00123", "12345", "23456", "34567"], "en", { sure: true })?.values).toEqual([123, 12345, 23456, 34567]);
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
  expect(profileOf(["Ida Nox <ida@example.org>", "Bo", "Cy <cy@example.org>"], "en").kind).toBe("mail");
  expect(profileOf(["5551234567", "5559876543", "5551112222"], "en").kind).toBe("phone");
  const colours = ["Red, White", "Blue", "Red", "White, Blue", "Blue, Red", "White", "Red, Blue", "White"];
  expect(profileOf(colours, "en")).toMatchObject({ kind: "text", split: "," });
  expect(profileOf(["red, white", "blue", "grey, white", "black", "red, blue", "green"], "en").split).toBe(",");
  expect(profileOf(["Mill Lane 4, back door", "High Street 9, first floor", "Quay 1, left"], "en").split).toBe("");
});
