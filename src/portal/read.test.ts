import { expect, it } from "vitest";
import { utils, write } from "xlsx";
import { decodeText, getSheet, parseText, readBook, visibleSheets } from "./read";
import { headingsOf, toCsv, toSheet } from "./table";

it("reads text cells as they are, with escaped quotes and mixed line endings", () => {
  const sheet = parseText('\uFEFFsep=;\r\nID;Note;Price;\n001;"Line ""A""\rLine B";3,50;\r\n002;=1+2;5,00;');
  expect(sheet.headers).toEqual(["ID", "Note", "Price"]);
  expect(sheet.rows).toEqual([
    ["001", 'Line "A"\nLine B', "3,50"],
    ["002", "=1+2", "5,00"],
  ]);
  expect(parseText("\n\tName, label\n1\tAlice").headers).toEqual(["Column 1", "Name, label"]);
  expect(decodeText(new Uint8Array([254, 255, 0, 65]).buffer)).toBe("A");
});

it("lets the header decide on the separator", () => {
  expect(parseText("Name;Price;Address\nTea;3,50;Mill Lane 4, back door").rows[0]).toEqual(["Tea", "3,50", "Mill Lane 4, back door"]);
  expect(parseText("a|b\n1|2", "").headers).toEqual(["a", "b"]);
  expect(parseText("a,b\n1,2", ";").headers).toEqual(["a,b"]);
});

it("refuses binary text, oversized tables and malformed quotes", async () => {
  expect(() => parseText("A\nB\0")).toThrow(/binary/);
  expect(() => parseText('A,B\n"unterminated,x')).toThrow(/quote/);
  expect(() => parseText('A,B\n"x"y,z')).toThrow(/closing quote/);
  expect(() => parseText(`A\n${"B\n".repeat(10001)}`)).toThrow(/10,000/);
  expect(() => parseText(`${"A,".repeat(80)}B\nx`)).toThrow(/80/);
  expect(() => parseText("only a header")).toThrow(/header row/);
  await expect(readBook(new TextEncoder().encode("A,B\nC,D").buffer)).rejects.toThrow(/workbook/);
});

it("reads old Windows text, but not every pile of bytes", () => {
  expect(decodeText(new Uint8Array([67, 97, 102, 233]).buffer)).toBe("Café");
  expect(() => decodeText(new Uint8Array([255, 216, 0, 1, 2]).buffer)).toThrow(/UTF-8/);
});

it("gives every column a heading of its own", () => {
  const sheet = toSheet([[], ["name", "Name", ""], ["A", 123, "x"]]);
  expect(sheet.headers).toEqual(["name", "Name (2)", "Column 3"]);
  expect(sheet.rows).toEqual([["A", "123", "x"]]);
  expect(headingsOf(sheet)).toEqual(["name", "Name (2)", "Column 3"]);
});

it("reads a real workbook without hidden rows, columns and sheets", async () => {
  const source = utils.book_new();
  const sheet = utils.aoa_to_sheet([
    ["ID", "Private", "Amount"],
    ["redacted", 1, 2],
    [7, "secret", 1234567890123],
  ]);
  sheet.A3.z = "0000";
  sheet["!cols"] = [{}, { hidden: true }];
  sheet["!rows"] = [{}, { hidden: true }];
  utils.book_append_sheet(source, sheet, "Public");
  utils.book_append_sheet(source, utils.aoa_to_sheet([["Secret"], ["value"]]), "Private");
  utils.book_set_sheet_visibility(source, "Private", 2);
  const book = await readBook(write(source, { type: "array", bookType: "xlsx" }));
  expect(visibleSheets(book)).toEqual(["Public"]);
  await expect(getSheet(book, "Private")).rejects.toThrow(/visible/);
  expect(await getSheet(book, "Public")).toEqual({ headers: ["ID", "Amount"], rows: [["0007", "1234567890123"]] });
});

it("keeps real dates of a workbook as days, however they are written", async () => {
  const source = utils.book_new();
  const sheet = utils.aoa_to_sheet([["Day", "Hour"], [45366, 0.5], [45367, 0.75]]);
  sheet.A2.z = "dd.mm.yyyy";
  sheet.A3.z = "m/d/yy";
  sheet.B2.z = "h:mm";
  sheet.B3.z = "h:mm";
  utils.book_append_sheet(source, sheet, "Dates");
  const table = await getSheet(await readBook(write(source, { type: "array", bookType: "xlsx" })), "Dates", "de");
  const day = Date.UTC(2024, 2, 15) / 864e5;
  expect(table.days).toEqual({ 0: [day, day + 1] });
  expect(table.rows[0]).toEqual(["15.03.2024", "12:00"]);
  // Excel writes its short date in the habit of the reader.
  expect(table.rows[1][0]).toBe("16.03.24");
});

it("writes a table back without starting a formula in somebody's spreadsheet", () => {
  expect(toCsv([["a", "b"], ["=1+2", "-3,5"], ['say "x"', "@me"]])).toBe('\uFEFFa,b\r\n\'=1+2,"-3,5"\r\n"say ""x""",\'@me\r\n');
});
