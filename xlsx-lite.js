/* Minimal .xlsx reader for the FDA recall table export: first sheet as rows of strings. Handles stored and deflated zip entries, shared and inline strings. */
const zlib = require("zlib");
function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("xlsx: no zip directory");
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const files = {};
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("xlsx: bad entry");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString("utf8");
    const data = buf.slice(off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28) + csize);
    files[name] = () => (method === 8 ? zlib.inflateRawSync(data) : data).toString("utf8");
    p += 46 + nl + xl + cl;
  }
  return files;
}
const unxml = (s) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, "&");
function readXlsx(buf) {
  const f = unzip(buf);
  const shared = f["xl/sharedStrings.xml"] ? (f["xl/sharedStrings.xml"]().match(/<si>[\s\S]*?<\/si>/g) || []).map((si) => unxml((si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).join(""))) : [];
  const sheetName = Object.keys(f).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheetName) throw new Error("xlsx: no sheet");
  const rows = [];
  for (const row of f[sheetName]().match(/<row[^>]*>[\s\S]*?<\/row>/g) || []) {
    const out = [];
    for (const c of row.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
      const ref = /r="([A-Z]+)\d+"/.exec(c), t = /t="([^"]+)"/.exec(c);
      let col = 0;
      if (ref) for (const ch of ref[1]) col = col * 26 + ch.charCodeAt(0) - 64;
      const v = /<v>([\s\S]*?)<\/v>/.exec(c), is = /<is>([\s\S]*?)<\/is>/.exec(c);
      out[(col || out.length + 1) - 1] = t && t[1] === "s" && v ? shared[+v[1]] || "" : is ? unxml(is[1]) : v ? unxml(v[1]) : "";
    }
    rows.push(Array.from(out, (x) => x || ""));
  }
  return rows;
}
module.exports = { readXlsx };
