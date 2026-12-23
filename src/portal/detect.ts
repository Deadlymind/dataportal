// Looks at a table and suggests what each column should do on the page.
import { headingsOf } from "./table";
import type { Role, Settings, Sheet, Slot, View } from "./types";
import { type Dates, type Numbers, type Profile, profileOf, readDates, readNumbers } from "./values";

export type Reading = { profile: Profile; dates: Dates | null; numbers: Numbers | null };
const readings = new WeakMap<Sheet, Map<string, Reading>>();

/** What stands in a column, as numbers or dates where it can be. Read once for each table. */
export function readingOf(sheet: Sheet, column: number, language: string, { order, decimal }: Pick<Slot, "order" | "decimal"> = {}): Reading {
  const known = readings.get(sheet) ?? new Map<string, Reading>();
  readings.set(sheet, known);
  const key = `${column} ${language} ${order ?? ""} ${decimal ?? ""}`;
  const found = known.get(key);
  if (found) return found;
  const cells = sheet.rows.map((row) => row[column]);
  const days = sheet.days?.[column];
  const amounts = sheet.amounts?.[column];
  const profile = profileOf(cells, language, days, amounts);
  // Asked for as numbers or dates, a column may be a little less tidy than when guessing.
  const dates = readDates(cells, days, order, 0.5);
  const numbers = dates && profile.kind === "date" ? null : readNumbers(cells, language, { sure: true, decimal, known: amounts });
  const plain = areYears(sheet.headers[column], cells);
  const reading = { profile: { ...profile, plain: profile.plain && plain }, dates, numbers: numbers && { ...numbers, plain: numbers.plain && plain } };
  known.set(key, reading);
  return reading;
}

/** Any of these words, alone or inside a heading, in the languages of the app. */
const says = (...words: string[]) => new RegExp(`(?<!\\p{L})(?:${words.join("|")})(?!\\p{L})`, "iu");

/** The first cells of a range that are neither number nor date, and how many there are. Null: visitors get a range. */
export function unreadable(sheet: Sheet, { source, order, decimal }: Slot, language: string): { all: boolean; count: number; cells: string[] } | null {
  const { dates, numbers } = readingOf(sheet, source, language, { order, decimal });
  const values = dates?.values ?? numbers?.values;
  const left = sheet.rows.flatMap((row, at) => (row[source] && (values?.[at] ?? null) === null ? [row[source]] : []));
  if (!left.length) return null;
  // Of cells that only do not fit each other, two different ones say more than the first two.
  const ends = left.map((cell) => cell.replace(/[\d\s.,]+/g, ""));
  const other = left[ends.findIndex((end) => end !== ends[0])] ?? left[1];
  return { all: !values, count: left.length, cells: [left[0], ...(other ? [other] : [])].map((cell) => (cell.length > 32 ? `${cell.slice(0, 30)}…` : cell)) };
}

const yearly = says("years?", "jahre?", "baujahr", "années?", "años?", "ann[oi]", "anos?", "ja(?:a|h)r", "rok", "года?", "рік", "yıl[ıi]?", "سنة", "عام", "वर्ष", "साल", "বছর", "সাল", "tahun", "năm", "سال", "built", "founded", "since", "seit", "born", "released", "published", "gebaut", "gegründet");
const yearSign = /年|연도|년도/;
const measured = says("prices?", "costs?", "amount", "sum", "total", "value", "weight", "length", "width", "height", "depth", "size", "area", "distance", "population", "power", "pages?", "visitors", "sales", "altitude", "elevation", "preis", "kosten", "betrag", "summe", "wert", "gewicht", "länge", "breite", "höhe", "tiefe", "größe", "fläche", "leistung", "einwohner", "prix", "coût", "montant", "poids", "longueur", "largeur", "hauteur", "precio", "coste", "peso", "largo", "ancho", "alto", "prezzo", "costo", "lunghezza", "larghezza", "altezza", "preço", "custo", "comprimento", "largura", "altura", "prijs", "gewicht", "lengte", "breedte", "hoogte", "cena", "waga", "długość", "wysokość", "цена", "вес", "длина", "высота", "ціна", "вага", "довжина", "висота", "fiyat[ıi]?", "ağırlık", "uzunluk", "yükseklik", "سعر", "السعر", "وزن", "الوزن", "طول", "الطول", "कीमत", "मूल्य", "वज़न", "দাম", "মূল্য", "ওজন", "harga", "berat", "panjang", "tinggi", "giá", "nặng", "dài", "cao", "قیمت", "eur", "usd", "gbp", "chf", "mm", "cm", "km", "kg", "g", "m²", "kw", "ps", "hp");
const measuredSign = /[€$£¥₹₽₺₩₴]|価格|値段|重さ|長さ|高さ|가격|무게|길이|높이|价格|價格|重量|长度|高度/;
/** Four digits are a year, unless the heading or the numbers themselves say otherwise: nothing is built in 1200, 1500, 1850 and 2400 only. */
function areYears(heading: string, cells: readonly string[]): boolean {
  if (yearly.test(heading) || yearSign.test(heading)) return true;
  if (measured.test(heading) || measuredSign.test(heading)) return false;
  const different = new Set(cells.filter(Boolean));
  return different.size < 4 || [...different].some((cell) => !cell.endsWith("0"));
}

const called = /\b(name|title|product|item|titel|titre|nom|produit|nombre|título|nome|titolo|naam|nazwa|tên|judul|nama)\b|^(ad|adı|isim|başlık|название|имя|наименование|назва|ім’я|名前|名称|名稱|题目|标题|이름|제목|상품명|الاسم|اسم|العنوان|नाम|शीर्षक|নাম|শিরোনাম|نام|عنوان)$/i;
const code = /(?<!\p{L})(?:id|no|nr|num|number|nummer|numéro|numero|número|sku|isbn|issn|ean|gtin|upc|code|código|codice|kod|zip|plz|postcode|postleitzahl|barcode|ref|reference|référence|referencia|inv|inventory|artikelnr)(?!\p{L}|\.? of(?!\p{L}))|nummer$|^(?:№|#|n°)|номер|артикул|رقم|番号|编号|編號|번호/iu;
export const isCode = (heading: string): boolean => code.test(heading);
/** What the maker would not like to read on a page for everybody. In all languages of the app, as far as headings go. */
const secret = new RegExp(
  [
    says("password", "passwort", "kennwort", "mot de passe", "contraseña", "senha", "wachtwoord", "hasło", "пароль", "şifre", "kata sandi", "mật khẩu", "كلمة المرور", "पासवर्ड", "পাসওয়ার্ড", "پاس ورڈ"),
    says("iban", "bic", "account n(?:o|umber)", "kontonummer", "credit card", "card number", "kreditkarte", "tax id", "social security", "ssn", "passport n(?:o|umber)", "steuernummer"),
    says("salary", "wages?", "gehalt", "lohn", "salaire", "salario", "sueldo", "stipendio", "salário", "salaris", "wynagrodzenie", "зарплата", "maaş", "gaji", "راتب", "वेतन", "বেতন", "تنخواہ"),
    says("date of birth", "birth ?da(?:te|y)", "dob", "geburtsdatum", "geburtstag", "date de naissance", "fecha de nacimiento", "data di nascita", "data de nascimento", "geboortedatum", "data urodzenia", "дата рождения", "дата народження", "doğum tarihi", "tanggal lahir", "ngày sinh", "تاريخ الميلاد", "जन्म तिथि", "জন্ম তারিখ", "تاریخ پیدائش"),
    says("(?:purchase|buying|cost) price", "price paid", "einkaufspreis", "einstandspreis", "ek[- ]preis", "prix d[’']achat", "precio de compra", "prezzo d[’']acquisto", "preço de compra", "inkoopprijs", "cena zakupu", "закупочная цена", "закупівельна ціна", "alış fiyatı", "harga beli", "giá nhập", "سعر الشراء", "क्रय मूल्य", "ক্রয় মূল্য", "قیمت خرید"),
    says("confidential", "vertraulich", "confidentiel(?:le)?", "confidencial", "riservato", "vertrouwelijk", "poufne", "конфиденциально", "конфіденційно", "gizli", "rahasia", "bí mật", "سري", "गोपनीय", "গোপনীয়", "خفیہ"),
    says("(?:internal|private)(?: (?:notes?|remarks?|comments?|info|use|only))?$", "(?:intern|internes?|privat|privé|interno|interna|privado|privato|wewnętrzne|prywatne|внутренн\\p{L}+|внутрішн\\p{L}+)(?: \\p{L}+)?$"),
  ]
    .map(({ source }) => source)
    .concat("パスワード|비밀번호|密码|密碼|生年月日|生日|出生日期|생년월일|給与|工资|薪资|급여|仕入|原価|进价|采购价|매입가|社外秘|機密|机密|内部|대외비")
    .join("|"),
  "iu",
);
const telephone = says("(?:tele)?phones?", "tel", "mobile", "cell", "fax", "whatsapp", "telefon[ou]?", "mobil", "handy", "handynummer", "rufnummer", "telefonnummer", "téléphone", "portable", "teléfono", "móvil", "cellulare", "telefone", "celular", "telefoon", "mobiel", "komórka", "телефон", "мобильный", "мобільний", "telepon", "điện thoại", "الهاتف", "هاتف", "फ़ोन", "फोन", "ফোন", "فون");
const telephoneSign = /電話|携帯|전화|휴대폰|电话|手机|手機/;
const calledPhone = (heading: string) => telephone.test(heading) || telephoneSign.test(heading);

/** How well a column would serve as the name of an entry. */
function asTitle(profile: Profile, heading: string, place: number): number {
  if (!profile.filled || profile.kind === "picture" || profile.kind === "mail" || profile.kind === "phone") return -9;
  const own = profile.different / profile.filled;
  return own * 3 + (called.test(heading) ? 2 : 0) - place * 0.25 - (profile.average > 60 ? 3 : 0) - (profile.kind === "text" ? 0 : 2.5) - (code.test(heading) ? 2 : 0);
}

export function suggest(sheet: Sheet, language: string): Slot[] {
  const headings = headingsOf(sheet);
  const profiles = headings.map((_, column) => readingOf(sheet, column, language).profile);
  const scores = profiles.map((profile, column) => asTitle(profile, headings[column], column));
  const title = scores.indexOf(Math.max(...scores));
  let picture = false;
  let onCard = 0;
  let long = 0;
  return headings.map((heading, source): Slot => {
    const { kind, different, filled, average, split, plain } = profiles[source];
    const slot = (role: Role, more: Partial<Slot> = {}): Slot => {
      const wordy = role === "text" && average > 60;
      const card = role === "title" || role === "picture" || (role !== "hidden" && (wordy ? long < 1 : onCard < 4));
      if (role === "category" || role === "range" || (role === "text" && !wordy)) onCard += 1;
      if (wordy) long += 1;
      return { source, role, card, ...more };
    };
    if (kind === "empty") return slot("hidden", { because: "empty" });
    // Long numbers under a heading such as ISBN are codes, under any other they may be phone numbers.
    const phone = kind === "phone" ? calledPhone(heading) || !code.test(heading) : kind === "number" && average >= 7 && calledPhone(heading);
    if (kind === "mail" || phone || secret.test(heading)) return slot("hidden", { because: "private" });
    if (source === title) return slot("title");
    if (kind === "picture") {
      const first = !picture;
      picture = true;
      return first ? slot("picture") : slot("hidden", { because: "second" });
    }
    if (kind === "phone") return slot("text");
    if (kind === "date") return slot("range");
    if (kind === "number") {
      const counted = !plain && (code.test(heading) || average >= 12 || (different === filled && filled > 3 && sheet.rows.every((row, at) => Number(row[source]) === Number(sheet.rows[0][source]) + at)));
      // Two or three different numbers are kinds ("1 star", "2 stars"), many are amounts.
      return slot(counted ? "text" : different <= 6 && filled >= different * 4 ? "category" : "range");
    }
    if (split) return slot("category", { split });
    const few = different <= Math.min(40, Math.max(3, filled * 0.45)) && different < filled && average <= 40;
    return slot(few ? "category" : "text");
  });
}

/** The layouts these columns are good for. */
export function viewsFor(sheet: Sheet, slots: readonly Slot[], language: string): View[] {
  const timed = slots.some((slot) => {
    if (slot.role !== "range") return false;
    const { dates, numbers } = readingOf(sheet, slot.source, language, slot);
    return Boolean(dates || numbers?.plain);
  });
  return ["cards", "table", ...(slots.some(({ role }) => role === "picture") ? (["gallery"] as const) : []), ...(timed ? (["timeline"] as const) : [])];
}

/** "city-guide_2024 (final).csv" as people would write it. */
export function titleFrom(fileName: string): string {
  const words = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return words && words === words.toLowerCase() ? words[0].toUpperCase() + words.slice(1) : words;
}

export const colourPairs = [
  { accent: "#0d4a4d", tab: "#c6421a" },
  { accent: "#22335f", tab: "#e0a526" },
  { accent: "#5a2036", tab: "#d98f5c" },
  { accent: "#2c4a26", tab: "#d4547a" },
  { accent: "#33383c", tab: "#2f7fd6" },
  { accent: "#7a3b12", tab: "#1f8a7a" },
] as const;

export function defaults(sheet: Sheet, title: string, language: string): Settings {
  const slots = suggest(sheet, language);
  return {
    title,
    summary: "",
    look: "index",
    scheme: "auto",
    ...colourPairs[0],
    views: viewsFor(sheet, slots, language),
    pageSize: 24,
    shortlist: true,
    letters: true,
    publish: null,
    id: "",
    slots,
  };
}

/** Moves a column to another role, before another one or at the end of its group. */
export function place(slots: readonly Slot[], source: number, role: Role, before?: number): Slot[] {
  const moved = slots.find((slot) => slot.source === source);
  if (!moved || before === source) return [...slots];
  const { because: _, ...plain } = moved;
  const next: Slot = { ...(role === moved.role ? moved : plain), role, card: moved.role === "hidden" && role !== "hidden" ? true : moved.card };
  const rest = slots.flatMap((slot): Slot[] => {
    if (slot.source === source) return [];
    // There is one title and one picture. The former one stays on the page as a text, or steps aside.
    if (slot.role === role && (role === "title" || role === "picture")) return [{ ...slot, role: role === "title" ? "text" : "hidden" }];
    return [slot];
  });
  const at = before === undefined ? -1 : rest.findIndex((slot) => slot.source === before);
  if (at < 0) return [...rest, next];
  return [...rest.slice(0, at), next, ...rest.slice(at)];
}
