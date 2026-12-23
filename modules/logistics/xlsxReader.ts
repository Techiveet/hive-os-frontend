/** Read the first worksheet of an .xlsx file into rows of cell text. */

const decoder = new TextDecoder("utf-8");

function decodeXml(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (entity, token: string) => {
    if (token === "amp") return "&";
    if (token === "lt") return "<";
    if (token === "gt") return ">";
    if (token === "quot") return '"';
    if (token === "apos") return "'";
    const code = token.startsWith("#x") ? Number.parseInt(token.slice(2), 16) : Number.parseInt(token.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
  });
}

function localNamePattern(name: string): string {
  return `(?:[\\w.-]+:)?${name}\\b`;
}

function innerText(xml: string): string {
  const visible = xml.replace(new RegExp(`<${localNamePattern("rPh")}\\b[^>]*>[\\s\\S]*?</${localNamePattern("rPh")}>`, "g"), "");
  return [...visible.matchAll(new RegExp(`<${localNamePattern("t")}(?:\\s[^>]*)?>([\\s\\S]*?)</${localNamePattern("t")}>`, "g"))]
    .map((match) => decodeXml(match[1] ?? ""))
    .join("");
}

function attribute(tag: string, name: string): string | undefined {
  const match = tag.match(new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${name}="([^"]*)"`));
  return match?.[1];
}

function columnIndex(cellRef: string): number {
  const letters = cellRef.replace(/[^A-Za-z]/g, "").toUpperCase();
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return Math.max(0, index - 1);
}

function sharedStrings(xml: string): string[] {
  return [...xml.matchAll(new RegExp(`<${localNamePattern("si")}(?:\\s[^>]*)?>([\\s\\S]*?)</${localNamePattern("si")}>`, "g"))]
    .map((match) => innerText(match[1] ?? ""));
}

function worksheetRows(xml: string, strings: string[]): string[][] {
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(new RegExp(`<${localNamePattern("row")}(?:\\s[^>]*)?>([\\s\\S]*?)</${localNamePattern("row")}>`, "g"))) {
    const cells: string[] = [];
    const rowXml = rowMatch[1] ?? "";
    for (const cellMatch of rowXml.matchAll(new RegExp(`<${localNamePattern("c")}(\\s[^>]*?)(?:/>|>([\\s\\S]*?)</${localNamePattern("c")}>)`, "g"))) {
      const attrs = cellMatch[1] ?? "";
      const body = cellMatch[2] ?? "";
      const column = columnIndex(attribute(attrs, "r") ?? "");
      const kind = attribute(attrs, "t");
      const raw = body.match(new RegExp(`<${localNamePattern("v")}(?:\\s[^>]*)?>([\\s\\S]*?)</${localNamePattern("v")}>`))?.[1];
      let value = "";
      if (kind === "s") value = strings[Number(raw ?? "")] ?? "";
      else if (kind === "inlineStr") value = innerText(body);
      else if (kind === "b") value = raw === "1" ? "TRUE" : "FALSE";
      else value = raw === undefined ? "" : decodeXml(raw);
      while (cells.length < column) cells.push("");
      cells[column] = value;
    }
    if (cells.some((cell) => cell.trim() !== "")) rows.push(cells);
  }
  return rows;
}

function firstSheetPath(entries: Map<string, Uint8Array>): string | undefined {
  const workbook = textEntry(entries, "xl/workbook.xml");
  const rels = textEntry(entries, "xl/_rels/workbook.xml.rels");
  if (workbook && rels) {
    const sheet = workbook.match(new RegExp(`<${localNamePattern("sheet")}\\b[^>]*>`));
    const relationId = sheet ? attribute(sheet[0], "id") : undefined;
    const relation = relationId
      ? [...rels.matchAll(/<Relationship\b[^>]*>/g)].find((match) => attribute(match[0], "Id") === relationId)
      : undefined;
    const target = relation ? attribute(relation[0], "Target") : undefined;
    if (target) {
      const path = resolveSheetTarget(target);
      if (entryBytes(entries, path)) return path;
    }
  }
  return [...entries.keys()].filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)).sort()[0];
}

function resolveSheetTarget(target: string): string {
  const cleaned = target.split("?")[0]?.replace(/\\/g, "/").replace(/^\//, "") ?? "";
  const parts = (cleaned.startsWith("xl/") ? cleaned.split("/") : ["xl", ...cleaned.split("/")]).filter((part) => part !== "" && part !== ".");
  const stack: string[] = [];
  for (const part of parts) {
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

function entryBytes(entries: Map<string, Uint8Array>, path: string): Uint8Array | undefined {
  const direct = entries.get(path);
  if (direct) return direct;
  const wanted = path.toLowerCase();
  for (const [name, bytes] of entries) {
    if (name.toLowerCase() === wanted) return bytes;
  }
  return undefined;
}

function textEntry(entries: Map<string, Uint8Array>, path: string): string | undefined {
  const bytes = entryBytes(entries, path);
  return bytes ? decoder.decode(bytes) : undefined;
}

function readZip(bytes: Uint8Array): Array<{ name: string; method: number; compressed: Uint8Array }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  const scanFrom = Math.max(0, bytes.length - 66_000);
  for (let offset = bytes.length - 22; offset >= scanFrom; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      end = offset;
      break;
    }
  }
  if (end < 0) throw new Error("The file is not an .xlsx workbook.");

  const count = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  const files: Array<{ name: string; method: number; compressed: Uint8Array }> = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("The Excel file could not be read.");
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!name || name.endsWith("/")) continue;
    if (compressedSize === 0xffffffff || localOffset === 0xffffffff) throw new Error("This Excel file is too large to read here.");

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    files.push({ name: name.replace(/\\/g, "/"), method, compressed: bytes.subarray(dataStart, dataStart + compressedSize) });
  }
  return files;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot read .xlsx files. Save the sheet as CSV instead.");
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const files = readZip(new Uint8Array(buffer));
  const entries = new Map<string, Uint8Array>();
  for (const file of files) {
    if (file.method === 0 || file.compressed.byteLength === 0) entries.set(file.name, file.compressed);
    else if (file.method === 8) entries.set(file.name, await inflate(file.compressed));
    else throw new Error("The Excel file uses a compression method that cannot be read.");
  }

  const sheetPath = firstSheetPath(entries);
  if (!sheetPath) throw new Error("The workbook has no worksheet.");
  const sheet = textEntry(entries, sheetPath);
  if (!sheet) throw new Error("The workbook has no worksheet.");
  const strings = textEntry(entries, "xl/sharedStrings.xml");
  return worksheetRows(sheet, strings ? sharedStrings(strings) : []);
}

/** Join worksheet rows so the existing comma/tab rate importer can parse them. */
export function rowsToTabSeparated(rows: string[][]): string {
  return rows
    .map((row) => row.map((cell) => cell.replace(/[\t\r\n]+/g, " ").trim()).join("\t"))
    .join("\n");
}
