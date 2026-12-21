import { expect, it } from "vitest";
import { utils, write } from "xlsx";
import { defaults, generate, project } from "./catalog";
import { decodeText, getSheet, parseText, readBook, visibleSheets } from "./imports";

it("imports Excel text as literal values, with escaped quotes and mixed line endings", () => {
  const sheet = parseText('\uFEFFsep=;\r\nID;Note;Price;\n001;"Line ""A""\rLine B";3,50;\r\n002;=1+2;5,00;');
  expect(sheet.headers).toEqual(["ID", "Note", "Price"]);
  expect(sheet.rows).toEqual([["001", 'Line "A"\nLine B', "3,50"], ["002", "=1+2", "5,00"]]);
  expect(parseText("\n\tName, label\n1\tAlice").headers).toEqual(["Column 1", "Name, label"]);
  expect(decodeText(new Uint8Array([254, 255, 0, 65]).buffer)).toBe("A");
});

it("refuses binary text, oversized records and malformed quoted fields", async () => {
  expect(() => parseText("A\nB\0")).toThrow(/binary/);
  expect(() => parseText('A,B\n"unterminated,x')).toThrow(/quote/);
  expect(() => parseText("A\n" + "B\n".repeat(10001))).toThrow(/10,000/);
  expect(() => parseText("A,".repeat(80) + "B\nx")).toThrow(/80/);
  await expect(readBook(new TextEncoder().encode("A,B\nC,D").buffer)).rejects.toThrow(/workbook/);
});

it("reads a real workbook, skipping hidden rows, columns and sheets without gaps", async () => {
  const source = utils.book_new();
  const sheet = utils.aoa_to_sheet([["ID", "Private", "Amount"], ["redacted", 1, 2], [7, "secret", 1234567890123]]);
  sheet.A3.z = "0000";
  sheet["!cols"] = [{}, { hidden: true }];
  sheet["!rows"] = [{}, { hidden: true }];
  utils.book_append_sheet(source, sheet, "Public");
  utils.book_append_sheet(source, utils.aoa_to_sheet([["Secret"], ["value"]]), "Private");
  utils.book_set_sheet_visibility(source, "Private", 2);
  const book = await readBook(write(source, { type: "array", bookType: "xlsx" }));
  expect(visibleSheets(book)).toEqual(["Public"]);
  await expect(getSheet(book, "Private")).rejects.toThrow(/visible/);
  expect(await getSheet(book, "Public")).toEqual({
    headers: ["ID", "Amount"], rows: [["0007", "1234567890123"]],
  });
});

it("removes unselected records and private criteria before serializing", () => {
  const sheet = parseText("Item|ReleaseCode\nPublic|allow123\nDraft134|deny456\n|allow123");
  const settings = { ...defaults(sheet), visible: [0], publish: { column: 1, value: "allow123" } };
  expect(project(sheet, settings).rows).toEqual([["Public"]]);
  expect(generate(sheet, settings)).not.toMatch(/ReleaseCode|allow123|deny456|Draft134/);
  expect(() => generate(sheet, { ...settings, pageSize: 0 })).toThrow();
});
