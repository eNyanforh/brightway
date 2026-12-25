import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { terms } from "../../../../shared/hiring.mjs";
import { fail } from "../network/network.schema.js";

export async function letter(o) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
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
    const face = strong ? bold : font;
    let part = "";
    const draw = () => {
      if (y < 65) sheet();
      page.drawText(part, { x: 48, y, size, font: face, color: strong ? accent : ink });
      y -= size + 5;
      part = "";
    };
    for (const char of value.replace(/\r/g, "")) {
      if (char === "\n") {
        draw();
        continue;
      }
      if (face.widthOfTextAtSize(part + char, size) > 495) draw();
      part += char;
    }
    draw();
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
