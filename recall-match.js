/* Recall matching, shared by the page and the server (which only uses extractUpcs).
   Matching runs on the phone, so scan history never leaves the device.
   A barcode match means the notice prints this barcode; a name match means the brand and most of the
   product's name appear in a notice that lists no barcode. Both are only "possible": lots and dates decide. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RecallMatch = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* Words that say nothing about which product it is */
  var STOP = {};
  ("the and with without of in a an for by from to or on at its it's oz fl g kg ml cl l lb lbs net wt weight pack pk pcs pieces piece ct count x " +
    "organic original classic product products brand food foods item items size sizes new style flavor flavour flavored flavoured variety assorted " +
    "bag bags box boxes jar jars can cans bottle bottles carton cartons tub tubs pouch pouches tray trays case cases container containers " +
    "keep frozen refrigerated distributed sold exclusively inc ltd llc co company corp uk usa").split(" ").forEach(function (w) { STOP[w] = 1; });

  /* Retailer own-brands put one name on thousands of products, so a one-word name never matches on them */
  var STORE_BRANDS = ["great value", "equate", "marketside", "member's mark", "kirkland", "kirkland signature", "trader joe's", "365", "365 whole foods market",
    "whole foods market", "kroger", "simple truth", "private selection", "good & gather", "market pantry", "favorite day", "publix", "h-e-b", "heb",
    "wegmans", "food lion", "aldi", "lidl", "tesco", "asda", "sainsbury's", "morrisons", "waitrose", "co-op", "the co-operative", "marks & spencer",
    "m&s", "iceland", "spar", "costco", "walmart", "target", "safeway", "signature select", "o organics", "meijer", "hy-vee", "great value organic"];

  var STORE_PLAIN;
  function plain(s) {
    s = String(s || "").toLowerCase();
    try { s = s.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {}
    return s.replace(/&/g, " and ").replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  STORE_PLAIN = STORE_BRANDS.map(plain);
  function words(s) { var p = plain(s); return p ? p.split(" ") : []; }
  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /[^s]s$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function keyWords(s) {
    var out = [], seen = {};
    words(s).forEach(function (w) {
      if (w.length < 3 || STOP[w] || /^\d+$/.test(w)) return;
      w = stem(w);
      if (!seen[w]) { seen[w] = 1; out.push(w); }
    });
    return out;
  }

  /* Barcodes as printed in a notice: "UPC 0 12345 67890 1", "UPC 78742-11213", "Barcode: 5285002251390", or a bare 11-14 digit run */
  function extractUpcs(text) {
    text = String(text || "");
    var found = {};
    function add(d) { if (d.length >= 8 && d.length <= 14) found[d] = 1; }
    var ctx = /(?:\bu\.?p\.?c\.?s?|\bean(?:-?13|-?8)?|\bgtin(?:-?1[234])?|\bbar\s?codes?)(?:\s*(?:codes?|numbers?|nos?\.?|#|\(s\)))?\s*[:#.\-]?\s*((?:\d[\d \-]{5,24}\d)(?:\s*(?:,|;|&|\/|\band\b|\bor\b)\s*\d[\d \-]{5,24}\d)*)/gi;
    var m;
    while ((m = ctx.exec(text))) {
      m[1].split(/,|;|&|\/|\band\b|\bor\b/i).forEach(function (part) {
        /* Groups can run into the next number ("UPC: 8 57294 00722 8 60 count"), so also keep each
           12-14 digit run of whole groups from the start, and an 11-digit one (a UPC printed without its check digit) */
        var acc = "";
        part.trim().split(/[\s\-]+/).forEach(function (t) {
          acc += t.replace(/[^\d]/g, "");
          if (acc.length >= 11 && acc.length <= 14) add(acc);
        });
        if (acc.length <= 14) add(acc);
        else part.trim().split(/\s+/).forEach(function (t) { add(t.replace(/[^\d]/g, "")); });
      });
    }
    var bare = /(?:^|[^\d\-])(\d{11,14})(?![\d\-])/g;
    while ((m = bare.exec(text))) add(m[1]);
    /* UPC-A and EAN-13 printed in their usual groups without a label: "0 72360 00208 6", "4 056489 722458" */
    var grouped = /(?:^|[^\d])(\d[ \-]\d{5}[ \-]\d{5}[ \-]\d|\d[ \-]\d{6}[ \-]\d{6})(?![\d])/g;
    while ((m = grouped.exec(text))) add(m[1].replace(/\D/g, ""));
    return Object.keys(found);
  }

  function normCode(c) { return String(c || "").replace(/\D/g, "").replace(/^0+/, ""); }

  /* Same barcode, ignoring leading zeros; notices sometimes leave off the final check digit */
  function codeMatches(scanned, printed) {
    var s = normCode(scanned), r = normCode(printed);
    if (s.length < 6 || r.length < 6) return false;
    if (s === r) return true;
    return s.length >= 11 && r.length >= 10 && s.slice(0, -1) === r;
  }

  function hasPhrase(hay, needle) {
    var h = " " + words(hay).join(" ") + " ", n = words(needle).join(" ");
    return n.length >= 3 && h.indexOf(" " + n + " ") !== -1;
  }

  function nameMatches(item, recall) {
    var brand = String(item.brand || "").split(",")[0].trim();
    if (plain(brand).replace(/ /g, "").length < 3) return false;
    var text = [recall.title, recall.product].join(" ");
    var hay = text + " " + (recall.firm || "");
    if (!hasPhrase(hay, brand)) return false;
    var brandWords = {};
    keyWords(brand).forEach(function (w) { brandWords[w] = 1; });
    var mine = keyWords(item.name).filter(function (w) { return !brandWords[w]; });
    if (!mine.length) return false;
    /* Each product the notice names is judged on its own, and the title as one more */
    var entries = String(recall.product || "").split(";").concat([recall.title || ""]);
    return entries.some(function (entry) {
      var theirs = keyWords(entry).filter(function (w) { return !brandWords[w]; });
      var set = {};
      theirs.forEach(function (w) { set[w] = 1; });
      var hits = mine.filter(function (w) { return set[w]; }).length;
      if (mine.length === 1) {
        /* A one-word name ("Nutella") only matches a notice for exactly that product, not "Nutella Croissant" */
        if (STORE_PLAIN.indexOf(plain(brand)) !== -1 || mine[0].length < 5) return false;
        return theirs.length === 1 && hits === 1;
      }
      return hits >= 2 && hits / mine.length >= 0.75;
    });
  }

  /* A name match needs the same kind of product: a cosmetic or sunscreen recall only names-matches a cosmetic scan,
     and a food recall only a food scan. A barcode match needs no such check. */
  function sameKind(item, r) {
    var personal = r.kind === "cosmetic" || r.kind === "drug";
    return personal === ((item.kind || "food") === "cosmetic");
  }

  /* items: [{code, name, brand, kind}]; recalls: [{id, upcs, title, product, firm, ...}]
     returns [{item, recall, how: "barcode"|"name"}], barcode matches first, one entry per item and recall */
  function match(items, recalls) {
    var out = [], seen = {};
    (items || []).forEach(function (item) {
      (recalls || []).forEach(function (r) {
        var key = r.id + "|" + item.code;
        if (seen[key]) return;
        var how = "";
        if (item.code && (r.upcs || []).some(function (u) { return codeMatches(item.code, u); })) how = "barcode";
        else if (!(r.upcs || []).length && sameKind(item, r) && nameMatches(item, r)) how = "name";
        if (!how) return;
        seen[key] = 1;
        out.push({ item: item, recall: r, how: how });
      });
    });
    out.sort(function (a, b) { return (a.how === "barcode" ? 0 : 1) - (b.how === "barcode" ? 0 : 1); });
    return out;
  }

  return { extractUpcs: extractUpcs, codeMatches: codeMatches, nameMatches: nameMatches, match: match, keyWords: keyWords };
});
