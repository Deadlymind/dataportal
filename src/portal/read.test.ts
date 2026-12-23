import { expect, it } from "vitest";
import { utils, write } from "xlsx";
import { readTable } from "./open.shared";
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
  // It says what it left out: a filter somebody forgot in Excel hides rows as well.
  expect(await getSheet(book, "Public")).toEqual({ headers: ["ID", "Amount"], rows: [["0007", "1234567890123"]], amounts: { 0: [7], 1: [1234567890123] }, left: { rows: 1, columns: 1 } });
});

it("takes the numbers of a workbook from its cells and writes them like the reader does", async () => {
  const source = utils.book_new();
  const sheet = utils.aoa_to_sheet([["Boat", "Weight", "Price", "Share"], ["Ada", 1.234, 1234.5, 0.125], ["Bo", 12, 80, 0.5], ["Cy", 3.5, 10500, 1]]);
  for (const row of [2, 3, 4]) {
    sheet[`B${row}`].z = "0.000";
    sheet[`C${row}`].z = '#,##0.00 "€"';
    sheet[`D${row}`].z = "0.0%";
  }
  utils.book_append_sheet(source, sheet, "Boats");
  const book = await readBook(write(source, { type: "array", bookType: "xlsx" }));
  const german = await getSheet(book, "Boats", "de");
  expect(german.rows).toEqual([["Ada", "1,234", "1.234,50 €", "12,5%"], ["Bo", "12,000", "80,00 €", "50,0%"], ["Cy", "3,500", "10.500,00 €", "100,0%"]]);
  expect(german.amounts).toEqual({ 1: [1.234, 12, 3.5], 2: [1234.5, 80, 10500], 3: [12.5, 50, 100] });
  const english = await getSheet(book, "Boats", "en");
  expect(english.rows[0]).toEqual(["Ada", "1.234", "1,234.50 €", "12.5%"]);
  expect(english.amounts).toEqual(german.amounts);
});

it("gives every row the value of a cell that is merged over several", async () => {
  const source = utils.book_new();
  const sheet = utils.aoa_to_sheet([["Boat", "Group", "Built"], ["Ada", "Metal", 1951], ["Bo", null, null], ["Cy", null, 1964], ["Di", "Wood", 1972]]);
  sheet["!merges"] = [
    { s: { r: 1, c: 1 }, e: { r: 3, c: 1 } },
    { s: { r: 1, c: 2 }, e: { r: 2, c: 2 } },
  ];
  utils.book_append_sheet(source, sheet, "Boats");
  const table = await getSheet(await readBook(write(source, { type: "array", bookType: "xlsx" })), "Boats", "en");
  expect(table.rows).toEqual([["Ada", "Metal", "1951"], ["Bo", "Metal", "1951"], ["Cy", "Metal", "1964"], ["Di", "Wood", "1972"]]);
  expect(table.amounts).toEqual({ 2: [1951, 1951, 1964, 1972] });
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

it("shows computed numbers without noise and does not believe in impossible dates", async () => {
  const source = utils.book_new();
  const sheet = utils.aoa_to_sheet([["Length", "Day"], [14.2 * 3, 45366], [0.1 + 0.2, 1e10], [4006381333931, 45367]]);
  for (const cell of ["B2", "B3", "B4"]) sheet[cell].z = "yyyy-mm-dd";
  utils.book_append_sheet(source, sheet, "Boats");
  const table = await getSheet(await readBook(write(source, { type: "array", bookType: "xlsx" })), "Boats", "en");
  expect(table.rows.map((row) => row[0])).toEqual(["42.6", "0.3", "4006381333931"]);
  expect(table.rows.map((row) => row[1])).toEqual(["2024-03-15", "10000000000", "2024-03-16"]);
  const day = Date.UTC(2024, 2, 15) / 864e5;
  expect(table.days).toEqual({ 1: [day, null, day + 1] });
});

it("finds the headings below the title of a report", async () => {
  const fleet = { headers: ["Name", "Kind", "Since"], rows: [["Heron", "Ketch", "1964"], ["Auk", "Dinghy", "1988"]] };
  expect(parseText("Fleet list;;\n;;\nName;Kind;Since\nHeron;Ketch;1964\nAuk;Dinghy;1988")).toEqual({ ...fleet, above: ["Fleet list"] });
  expect(parseText("Fleet list\nAs of May\n\nName,Kind,Since\nHeron,Ketch,1964\nAuk,Dinghy,1988")).toEqual({ ...fleet, above: ["Fleet list", "As of May"] });
  expect(parseText("Boats, sails and oars\nName;Kind;Since\nHeron;Ketch;1964\nAuk;Dinghy;1988")).toEqual({ ...fleet, above: ["Boats, sails and oars"] });
  expect(parseText("Prices\nThing,Price\nOar,12\nSail,140")).toEqual({ headers: ["Thing", "Price"], rows: [["Oar", "12"], ["Sail", "140"]], above: ["Prices"] });
  // Where only the first column has a name, it is a heading and no title.
  expect(parseText("Word;\nHund;dog\nKatze;cat").headers).toEqual(["Word", "Column 2"]);
  expect(parseText("Name,Kind\nHeron\nAuk").headers).toEqual(["Name", "Kind"]);
  // One column stays one column, whatever stands in its texts.
  expect(parseText("Address\n12 High Street, Oxford, UK\n3 Low Road, Bath, UK").rows).toEqual([["12 High Street, Oxford, UK"], ["3 Low Road, Bath, UK"]]);
  expect(parseText("Name\nMiller, Ann, Dr\nSmith, Bob, Dr").headers).toEqual(["Name"]);
  expect(parseText("Name;;\nHeron;Ketch;1964").headers).toEqual(["Name", "Column 2", "Column 3"]);

  const source = utils.book_new();
  utils.book_append_sheet(source, utils.aoa_to_sheet([["Fleet list"], [], ["Name", "Kind", "Since"], ["Heron", "Ketch", new Date(Date.UTC(1964, 4, 2))], ["Auk", "Dinghy", new Date(Date.UTC(1988, 0, 9))]], { cellDates: true }), "Fleet");
  const table = await getSheet(await readBook(write(source, { type: "array", bookType: "xlsx" })), "Fleet", "en");
  expect(table).toMatchObject({ headers: ["Name", "Kind", "Since"], above: ["Fleet list"], days: { 2: [Date.UTC(1964, 4, 2) / 864e5, Date.UTC(1988, 0, 9) / 864e5] } });
});

it("goes by what a file holds and not by what it is called", async () => {
  const source = utils.book_new();
  utils.book_append_sheet(source, utils.aoa_to_sheet([["Boat"], ["Grey Heron"]]), "Fleet");
  const open = (name: string, content: BlobPart) => readTable({ file: new File([content], name), language: "en" });
  expect((await open("export.csv", write(source, { type: "array", bookType: "xlsx" }))).worksheets).toEqual(["Fleet"]);
  expect((await open("export.xls", "Boat\tPrice\nGrey Heron\t3,50")).sheet.rows).toEqual([["Grey Heron", "3,50"]]);
  await expect(open("export.xls", "<html><table><tr><td>Boat</td></tr></table></html>")).rejects.toThrow(/workbook/);
  await expect(open("broken.xlsx", new Uint8Array([1, 0, 2, 0]))).rejects.toThrow(/workbook/);
  await expect(open("empty.csv", "")).rejects.toThrow(/empty/);
});

it("writes a table back without starting a formula in somebody's spreadsheet", () => {
  expect(toCsv([["a", "b"], ["=1+2", "-3,5"], ['say "x"', "@me"]])).toBe('\uFEFFa,b\r\n\'=1+2,"-3,5"\r\n"say ""x""",\'@me\r\n');
});
