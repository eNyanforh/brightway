import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const resolve = createRequire(import.meta.url).resolve;
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { terms } from "../../../../shared/hiring.mjs";
import { fail } from "../network/network.schema.js";

export async function letter(o) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.registerFontkit(fontkit);
  const fonts = [font];
  const missing = new Set(
    Array.from(
      [o.name, o.title, o.organization, ...Object.values(o.fields)]
        .join("")
        .normalize("NFC")
        .replace(/[\n\r]/g, ""),
      (c) => c.codePointAt(0),
    ),
  );
  function cover(face) {
    for (const code of face.getCharacterSet()) missing.delete(code);
  }
  cover(font);
  for (const script of [
    "latin-ext",
    "cyrillic",
    "greek",
    "vietnamese",
    "greek-ext",
    "cyrillic-ext",
    "chinese-simplified",
  ]) {
    if (!missing.size) break;
    const family = script === "chinese-simplified" ? "noto-sans-sc" : "noto-sans";
    const path = resolve(`@fontsource/${family}/files/${family}-${script}-400-normal.woff`);
    const bytes = await readFile(path);
    const face = fontkit.create(bytes);
    if (![...missing].some((c) => face.hasGlyphForCodePoint(c))) continue;
    const embedded = await doc.embedFont(bytes, { subset: true });
    fonts.push(embedded);
    cover(embedded);
  }
  if (missing.size)
    throw fail(
      400,
      "Unsupported offer character U+" +
        [...missing][0].toString(16).toUpperCase() +
        ". Review the name and terms before approval.",
    );
  const glyphs = new Map();
  for (const face of fonts)
    for (const code of face.getCharacterSet()) if (!glyphs.has(code)) glyphs.set(code, face);
  const ink = rgb(0.06, 0.18, 0.3),
    accent = rgb(0.02, 0.4, 0.42);
  let page, y;
  function sheet() {
    page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 830, width: 595, height: 12, color: accent });
    page.drawText(
      "EMPLOYMENT OFFER     /     " +
        o.revision +
        "                                         PAGE " +
        doc.getPageCount(),
      { x: 48, y: 30, size: 9, font: bold, color: accent },
    );
    y = 782;
  }
  function line(value, size = 11, strong = false) {
    let x = 48,
      part = "",
      face;
    const flush = () => {
      if (!part) return;
      if (y < 65) sheet();
      page.drawText(part, { x, y, size, font: face, color: strong ? accent : ink });
      x += face.widthOfTextAtSize(part, size);
      part = "";
    };
    const newline = () => {
      flush();
      x = 48;
      y -= size + 5;
    };
    for (const token of value.normalize("NFC").replace(/\r\n?/g, "\n").split(/(\s+)/)) {
      if (token && !/\s/.test(token)) {
        const width = Array.from(token).reduce((sum, ch) => {
          const f = glyphs.get(ch.codePointAt(0));
          return sum + (strong && f === font ? bold : f).widthOfTextAtSize(ch, size);
        }, 0);
        if (width <= 495 && x + (part ? face.widthOfTextAtSize(part, size) : 0) + width > 543) newline();
      }
      for (const char of token) {
        if (char === "\n") {
          newline();
          continue;
        }
        let next = glyphs.get(char.codePointAt(0));
        if (strong && next === font) next = bold;
        if (next !== face) {
          flush();
          face = next;
        }
        if (x + face.widthOfTextAtSize(part + char, size) > 543) newline();
        part += char;
      }
    }
    newline();
    y -= 4;
  }
  sheet();
  try {
    line(o.organization, 19, true);
    line(o.fields.letterhead);
    line("Employment offer", 18, true);
    line("To " + o.name + "  /  " + o.title, 13);
    for (const [key, label] of Object.entries(terms)) {
      if (key === "letterhead" || !o.fields[key]) continue;
      line(label + " — " + o.fields[key]);
    }
    line(
      "This offer is not an executed employment contract. An online response is not a certified digital signature.",
      10,
      true,
    );
  } catch {
    throw fail(400, "The PDF font cannot render some characters in these terms.");
  }
  return Buffer.from(await doc.save());
}
export function calendar(round, name) {
  const utc = (t) => new Date(t).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const escape = (s) =>
    s
      .replaceAll("\\", "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/[,;]/g, (c) => "\\" + c);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BrightWay//Recruitment//EN",
    "BEGIN:VEVENT",
    "UID:" + round.id + "@brightway",
    "DTSTAMP:" + utc(round.created),
    "DTSTART:" + utc(round.starts),
    "DTEND:" + utc(round.ends),
    "SUMMARY:" + escape(name + " interview"),
    "LOCATION:" + escape(round.location),
    "DESCRIPTION:" + escape(round.instructions),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map((s) => {
      let out = "",
        len = 0;
      for (const char of s) {
        const n = Buffer.byteLength(char);
        if (len + n > 75) {
          out += "\r\n ";
          len = 1;
        }
        out += char;
        len += n;
      }
      return out;
    })
    .join("\r\n");
}
