/* Skincare check: reads a cosmetic's ingredient list (INCI names) and picks out ingredients people often avoid,
   the kind of sunscreen filters it uses, and matches against the person's profile. Used by the page; tests load it in Node.
   Wording stays neutral: each note says why some people avoid an ingredient or what a regulator decided, never that a product is unsafe. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SkinCheck = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var FRAGRANCE_ALLERGENS = ["limonene", "linalool", "citronellol", "geraniol", "citral", "eugenol", "isoeugenol", "coumarin", "hexyl cinnamal",
    "benzyl salicylate", "benzyl benzoate", "benzyl cinnamate", "cinnamal", "cinnamyl alcohol", "farnesol", "alpha-isomethyl ionone", "amyl cinnamal",
    "amylcinnamyl alcohol", "anise alcohol", "anisyl alcohol", "hydroxycitronellal", "evernia prunastri", "evernia furfuracea", "oakmoss extract",
    "methyl 2-octynoate", "butylphenyl methylpropional", "hydroxyisohexyl 3-cyclohexene carboxaldehyde"];

  /* Display order is the order here. tone: high (banned or barred in the US, UK or EU), mid (often avoided), low (worth knowing). */
  var GROUPS = [
    { key: "mercury", title: "Mercury", tone: "high", terms: ["mercury", "mercurous chloride", "mercuric chloride", "calomel", "hydrargyrum"],
      why: "Mercury turns up in some imported skin-lightening creams. It is toxic, and the US, UK and EU bar it from skin creams." },
    { key: "hydroquinone", title: "Hydroquinone", tone: "high", terms: ["hydroquinone"],
      why: "A skin lightener. The US stopped allowing it over the counter in 2020, and the UK and EU bar it from cosmetics." },
    { key: "formaldehyde", title: "Formaldehyde releasers", tone: "mid",
      terms: ["dmdm hydantoin", "imidazolidinyl urea", "diazolidinyl urea", "quaternium-15", "2-bromo-2-nitropropane-1,3-diol", "bronopol",
        "5-bromo-5-nitro-1,3-dioxane", "sodium hydroxymethylglycinate", "methenamine", "polyoxymethylene urea", "benzylhemiformal", "formaldehyde", "formalin", "methylene glycol"],
      why: "Preservatives that slowly give off formaldehyde, a known skin allergen. The EU now requires a warning when a product releases even small amounts." },
    { key: "isothiazolinones", title: "Isothiazolinone preservatives", tone: "mid",
      terms: ["methylisothiazolinone", "methylchloroisothiazolinone", "benzisothiazolinone", "octylisothiazolinone", "kathon cg"],
      why: "A common cause of skin allergy from cosmetics. The EU banned methylisothiazolinone in leave-on products in 2017." },
    { key: "fragrance", title: "Fragrance", tone: "mid", terms: ["parfum", "parfume", "fragrance", "perfume"].concat(FRAGRANCE_ALLERGENS),
      why: "Fragrance is one of the most common causes of skin allergy from cosmetics. “Fragrance” on a label can stand for many chemicals, so the EU makes brands name the most common fragrance allergens, such as limonene and linalool." },
    { key: "parabens", title: "Parabens", tone: "mid",
      terms: ["methylparaben", "ethylparaben", "propylparaben", "butylparaben", "isobutylparaben", "isopropylparaben", "benzylparaben", "pentylparaben", "phenylparaben"],
      why: "Preservatives some people avoid over possible hormone-like effects. The EU caps propyl- and butylparaben and has banned five others; methyl- and ethylparaben are widely seen as low concern." },
    { key: "oxybenzone", title: "Oxybenzone or octinoxate", tone: "mid",
      terms: ["oxybenzone", "benzophenone-3", "octinoxate", "ethylhexyl methoxycinnamate", "octyl methoxycinnamate"],
      why: "Sunscreen filters some people avoid. FDA studies found they are absorbed into the blood, which FDA says needs more study but doesn't show harm, and Hawaii banned their sale in 2021 over coral reef concerns." },
    { key: "homosalate", title: "Homosalate", tone: "low", terms: ["homosalate"],
      why: "A sunscreen filter the EU now limits to 7.34% and to face products, after its scientists questioned higher levels." },
    { key: "octocrylene", title: "Octocrylene", tone: "low", terms: ["octocrylene"],
      why: "A sunscreen filter that can slowly break down into benzophenone as a product ages. The EU limits it to 10%." },
    { key: "mbc", title: "4-MBC", tone: "high", terms: ["4-methylbenzylidene camphor", "enzacamene"],
      why: "A sunscreen filter the EU stopped allowing in cosmetics in 2025 over possible hormone effects." },
    { key: "triclosan", title: "Triclosan or triclocarban", tone: "mid", terms: ["triclosan", "triclocarban"],
      why: "Antibacterial ingredients the FDA removed from consumer hand and body soaps in 2016." },
    { key: "phthalates", title: "Phthalates", tone: "mid", terms: ["diethyl phthalate", "dibutyl phthalate", "dimethyl phthalate"],
      why: "Some people avoid phthalates over possible hormone effects. The EU bans dibutyl phthalate in cosmetics." },
    { key: "ppd", title: "Hair-dye allergens", tone: "mid", terms: ["p-phenylenediamine", "para-phenylenediamine", "phenylenediamine", "toluene-2,5-diamine"],
      why: "Hair-dye ingredients that are a well-known cause of strong allergic reactions. Dye makers advise a patch test first." },
    { key: "bha", title: "BHA", tone: "mid", terms: ["butylated hydroxyanisole"],
      why: "A preservative California lists as possibly causing cancer (Proposition 65)." },
    { key: "dea", title: "Cocamide DEA", tone: "mid", terms: ["cocamide dea", "diethanolamine", "lauramide dea"],
      why: "Foaming agents California lists as possibly causing cancer (Proposition 65)." },
    { key: "talc", title: "Talc", tone: "low", terms: ["talc", "talcum"],
      why: "Some people avoid talc because some talc products have tested positive for asbestos in FDA sampling." },
    { key: "sls", title: "Sodium lauryl sulfate", tone: "low", terms: ["sodium lauryl sulfate", "ammonium lauryl sulfate", "sodium dodecyl sulfate"],
      why: "A strong cleanser that can dry or irritate sensitive skin. Sodium laureth sulfate is milder." },
    { key: "alcohol", title: "Drying alcohol high on the list", tone: "low", terms: ["alcohol denat", "alcool denat", "sd alcohol", "denatured alcohol"], early: 5,
      why: "Listed near the start, so there is a fair amount. It can dry or bother sensitive skin." },
    { key: "siloxanes", title: "Cyclic silicones", tone: "low", terms: ["cyclotetrasiloxane", "cyclopentasiloxane", "cyclohexasiloxane", "cyclomethicone"],
      why: "Silicones the EU has restricted in cosmetics because they persist in the environment." }
  ];

  /* Sunscreen filters, by the US name first, then other names (INCI) */
  var CHEM = [["avobenzone", "butyl methoxydibenzoylmethane"], ["oxybenzone", "benzophenone-3"], ["octinoxate", "ethylhexyl methoxycinnamate", "octyl methoxycinnamate"],
    ["octisalate", "ethylhexyl salicylate", "octyl salicylate"], ["homosalate"], ["octocrylene"], ["ensulizole", "phenylbenzimidazole sulfonic acid", "sodium phenylbenzimidazole sulfonate"],
    ["bemotrizinol", "bis-ethylhexyloxyphenol methoxyphenyl triazine"], ["bisoctrizole", "methylene bis-benzotriazolyl tetramethylbutylphenol"],
    ["ecamsule", "terephthalylidene dicamphor sulfonic acid"], ["drometrizole trisiloxane"], ["diethylamino hydroxybenzoyl hexyl benzoate"],
    ["ethylhexyl triazone", "octyl triazone"], ["iscotrizinol", "diethylhexyl butamido triazone"], ["tris-biphenyl triazine"], ["meradimate", "menthyl anthranilate"],
    ["padimate o", "ethylhexyl dimethyl paba"], ["sulisobenzone", "benzophenone-4"], ["dioxybenzone", "benzophenone-8"], ["cinoxate"], ["polysilicone-15"],
    ["amiloxate", "isoamyl p-methoxycinnamate"], ["enzacamene", "4-methylbenzylidene camphor"], ["bisdisulizole disodium", "disodium phenyl dibenzimidazole tetrasulfonate"],
    ["methoxypropylamino cyclohexenylidene ethoxyethylcyanoacetate"], ["aminobenzoic acid", "paba"]];
  var MINERAL = [["zinc oxide"], ["titanium dioxide", "ci 77891"]];

  /* Profile checks that make sense on skin: allergens by their INCI plant names, animal-derived ingredients, alcohol, dyes */
  /* Each entry is [what to call it, ...INCI and common names to look for] */
  var PROFILE_TERMS = {
    nuts: [["almond", "almond", "prunus amygdalus", "prunus dulcis"], ["walnut", "walnut", "juglans regia"], ["hazelnut", "hazelnut", "corylus avellana"],
      ["macadamia", "macadamia"], ["Brazil nut", "brazil nut", "bertholletia excelsa"], ["pistachio", "pistachio", "pistacia vera"], ["cashew", "cashew", "anacardium occidentale"],
      ["pecan", "pecan", "carya illinoinensis"]],
    peanuts: [["peanut", "peanut", "arachis hypogaea", "arachis oil"]],
    soybeans: [["soy", "soy", "soya", "soybean", "glycine soja", "glycine max"]],
    milk: [["milk", "lac", "lactis", "lactose", "casein", "whey", "milk protein", "goat milk", "goats milk", "goat's milk", "cow's milk", "cows milk", "milk powder"]],
    eggs: [["egg", "egg", "egg yolk", "ovum", "albumen"]],
    "sesame-seeds": [["sesame", "sesame", "sesamum indicum"]],
    mustard: [["mustard", "mustard", "sinapis alba", "brassica juncea", "brassica nigra"]],
    gluten: [["wheat", "wheat", "triticum vulgare", "triticum aestivum"], ["barley", "barley", "hordeum vulgare"], ["rye", "secale cereale"]],
    fish: [["fish", "fish oil", "fish collagen", "piscum"]],
    crustaceans: [["shellfish", "shellfish", "crustacean"], ["chitosan (often from shellfish)", "chitosan"]]
  };
  var NOT_VEGAN = [["beeswax", "beeswax", "cera alba", "cera flava"], ["lanolin", "lanolin"], ["carmine", "carmine", "ci 75470", "cochineal"], ["honey", "honey", "mel", "mel extract"],
    ["milk", "lac", "lactis", "lactose", "casein", "milk protein", "goat milk", "goats milk", "goat's milk"], ["collagen", "collagen"], ["keratin", "keratin"], ["elastin", "elastin"],
    ["snail secretion", "snail secretion"], ["tallow", "tallow", "sodium tallowate"], ["shellac", "shellac"], ["propolis", "propolis"], ["royal jelly", "royal jelly"],
    ["silk", "silk", "sericin"], ["guanine", "guanine"], ["gelatin", "gelatin"], ["placenta", "placenta"], ["egg", "egg", "ovum"]];
  var NOT_VEGETARIAN = [["carmine", "carmine", "ci 75470", "cochineal"], ["collagen", "collagen"], ["elastin", "elastin"], ["tallow", "tallow", "sodium tallowate"],
    ["guanine", "guanine"], ["gelatin", "gelatin"], ["placenta", "placenta"]];
  var MEAT_TERMS = { pork: [["lard", "lard", "porcine"], ["gelatin", "gelatin"]], beef: [["tallow", "tallow", "sodium tallowate"], ["gelatin", "gelatin"], ["bovine", "bovine"]],
    lamb: [["tallow", "tallow", "sodium tallowate"]], chicken: [] };

  /* ---------- matching ---------- */
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function termRe(t) {
    var body = t.split(/[\s\-]+/).map(esc).join("[\\s\\-]*");
    return new RegExp("(^|[^a-z0-9])(" + body + ")(?![a-z0-9])", "g");
  }
  var reCache = {};
  function reFor(t) { return reCache[t] || (reCache[t] = termRe(t)); }

  /* "paraben-free", "free of parfum", "no fragrance" say the opposite */
  function negated(lower, start, end) {
    if (/^\s*-?\s*(free|frei|libre)\b/.test(lower.slice(end, end + 10))) return true;
    return /(^|[^a-z])(no|non|without|free of|free from|sans|zero|ohne|0%)\s*-?\s*$/.test(lower.slice(Math.max(0, start - 14), start));
  }
  /* All places where any of the terms appears: [{start, end, text}] */
  function findAll(lower, original, terms) {
    var out = [];
    terms.forEach(function (t) {
      var re = reFor(t), m;
      re.lastIndex = 0;
      while ((m = re.exec(lower))) {
        var start = m.index + m[1].length, end = start + m[2].length;
        if (!negated(lower, start, end)) out.push({ start: start, end: end, text: original.slice(start, end), term: t });
        if (re.lastIndex === m.index) re.lastIndex++;
      }
    });
    /* Drop a hit that sits inside a longer one ("Cinnamal" within "Hexyl Cinnamal") */
    return out.filter(function (h) { return !out.some(function (o) { return o !== h && o.start <= h.start && o.end >= h.end && (o.end - o.start) > (h.end - h.start); }); });
  }
  function tidy(s) { s = String(s).replace(/\s+/g, " ").trim(); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }

  /* Ingredient list split into items, to find a word that is a whole item ("Alcohol", "Aroma") and an item's position */
  function items(text) {
    return String(text || "").split(/[,;•·]|\.\s|\s\/\s|\n/).map(function (s) {
      return s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\*+/g, " ").replace(/\b\d+(\.\d+)?\s*%/g, " ").replace(/[^a-z0-9\- ]+/g, " ").replace(/\s+/g, " ").trim();
    }).filter(Boolean);
  }

  function hasList(p) {
    var t = String((p && p.ingredients_text) || "").trim();
    return t.length >= 15 && /[a-z]{4}/i.test(t);
  }

  function isSunscreenContext(p, chemFound) {
    var cats = (p.categories_tags || []).join(" ").toLowerCase();
    var name = [p.product_name, p.product_name_en, p.generic_name].join(" ").toLowerCase();
    var labels = (p.labels_tags || []).join(" ").toLowerCase();
    if (/sunscreen|suncare|sun-protection|in-sun-protections|sun protection|solaire|sonnenschutz/.test(cats)) return true;
    if (/\bspf\s*\d|\bspf\b|sunscreen|sun ?screen|sun ?block|sun (cream|lotion|spray|milk|stick|fluid|protect)|solaire|sonnen|\bfps\s*\d|\blsf\s*\d/.test(name)) return true;
    if (/spf|uva|uvb|pa\+/.test(labels)) return true;
    return chemFound.length >= 2;
  }

  /* p: an Open Beauty Facts product. Returns what the page shows. */
  function analyze(p) {
    p = p || {};
    var original = String(p.ingredients_text || "");
    var lower = original.toLowerCase();
    if (lower.length !== original.length) lower = original.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); });
    var list = hasList(p), its = items(original);
    var res = { hasList: list, flags: [], marks: [], sunscreen: null, fragranceFree: false };
    if (!list) return res;

    GROUPS.forEach(function (g) {
      var hits = findAll(lower, original, g.terms);
      if (g.key === "fragrance") {
        /* "Aroma" means flavour or fragrance only when it stands alone as an item */
        if (its.indexOf("aroma") !== -1) { var i = lower.search(/(^|[^a-z])aroma(?![a-z])/); if (i !== -1) { var s = i + (lower.charAt(i) === "a" ? 0 : 1); hits.push({ start: s, end: s + 5, text: original.slice(s, s + 5), term: "aroma" }); } }
      }
      if (g.early) {
        /* Only when it is among the first few ingredients */
        var first = its.slice(0, g.early).join(" , ");
        if (!findAll(first, first, g.terms).length) hits = [];
      }
      if (!hits.length) return;
      var names = [], seen = {};
      hits.forEach(function (h) { var n = tidy(h.text); if (!seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; names.push(n); } });
      res.flags.push({ key: g.key, title: g.title, tone: g.tone, why: g.why, found: names });
      hits.forEach(function (h) { res.marks.push({ start: h.start, end: h.end, key: g.key, tone: g.tone }); });
    });
    res.fragranceFree = !res.flags.some(function (f) { return f.key === "fragrance"; });

    var chem = [], mineral = [];
    CHEM.forEach(function (names) { if (findAll(lower, original, names).length) chem.push(names[0]); });
    MINERAL.forEach(function (names) {
      var hits = findAll(lower, original, names);
      if (!hits.length) return;
      /* Next to chemical filters, zinc oxide or titanium dioxide counts as a filter only when given as an active (with a %) or listed early;
         further down the list it is usually there for colour or texture */
      if (chem.length) {
        var active = hits.some(function (h) { return /^\s*[\(\-:]?\s*\d+(\.\d+)?\s*%/.test(lower.slice(h.end, h.end + 12)); });
        var early = its.slice(0, 6).some(function (x) { return findAll(x, x, names).length > 0; });
        if (!active && !early) return;
      }
      mineral.push(names[0]);
    });
    if ((chem.length || mineral.length) && isSunscreenContext(p, chem)) {
      res.sunscreen = { type: chem.length && mineral.length ? "hybrid" : chem.length ? "chemical" : "mineral", chemical: chem, mineral: mineral };
    }
    /* Overlapping marks: keep the earliest, longest */
    res.marks.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var kept = [], last = -1;
    res.marks.forEach(function (m) { if (m.start >= last) { kept.push(m); last = m.end; } });
    res.marks = kept;
    return res;
  }

  /* Profile: prefs is the page's { key: true } object; analysis from analyze(p). Returns null when nothing is switched on. */
  var SKIN_PREFS = ["fragrance", "parabens", "sulfates", "uvchem"];
  function profile(p, a, prefs) {
    var used = SKIN_PREFS.concat(Object.keys(PROFILE_TERMS), ["vegan", "vegetarian", "palm", "pork", "beef", "lamb", "alcohol", "dyes"]);
    var on = Object.keys(prefs || {}).filter(function (k) { return prefs[k] && used.indexOf(k) !== -1; });
    if (!on.length) return null;
    var bad = [], unsure = [];
    var original = String(p.ingredients_text || ""), lower = original.toLowerCase(), its = items(original);
    var tags = p.ingredients_analysis_tags || [];
    var has = function (t) { return tags.indexOf("en:" + t) !== -1; };
    var flag = function (k) { return a.flags.some(function (f) { return f.key === k; }); };
    var found = function (groups) {
      var out = [];
      groups.forEach(function (g) { if (findAll(lower, original, g.slice(1)).length) out.push(g[0]); });
      return out;
    };
    var check = function (key, test, label) {
      if (!prefs[key]) return;
      if (!a.hasList) { unsure.push(label); return; }
      var r = test();
      if (r) bad.push(r);
    };
    check("fragrance", function () { return flag("fragrance") ? "lists fragrance" : ""; }, "fragrance");
    check("parabens", function () { return flag("parabens") ? "has parabens" : ""; }, "parabens");
    check("sulfates", function () { return flag("sls") ? "has sodium lauryl sulfate" : ""; }, "sulfates");
    check("uvchem", function () { return a.sunscreen && a.sunscreen.chemical.length ? "uses chemical sunscreen filters" : ""; }, "sunscreen filters");
    Object.keys(PROFILE_TERMS).forEach(function (k) {
      check(k, function () { var f = found(PROFILE_TERMS[k]); return f.length ? "ingredients mention " + f.join(", ") : ""; }, k === "sesame-seeds" ? "sesame" : k === "soybeans" ? "soy" : k === "crustaceans" ? "shellfish" : k === "nuts" ? "tree nuts" : k);
    });
    if (prefs.vegan) {
      if (has("non-vegan")) bad.push("not vegan");
      else if (!a.hasList) unsure.push("vegan status");
      else { var nv = found(NOT_VEGAN); if (nv.length) bad.push("ingredients mention " + nv.join(", ")); else if (!has("vegan")) unsure.push("vegan status (some ingredients can come from plants or animals)"); }
    }
    if (prefs.vegetarian) {
      if (has("non-vegetarian")) bad.push("not vegetarian");
      else if (a.hasList) { var nveg = found(NOT_VEGETARIAN); if (nveg.length) bad.push("ingredients mention " + nveg.join(", ")); }
      else unsure.push("vegetarian status");
    }
    if (prefs.palm) {
      if (has("palm-oil")) bad.push("contains palm oil");
      else if (a.hasList && findAll(lower, original, ["elaeis guineensis", "palm oil", "palm kernel oil"]).length) bad.push("contains palm oil");
      else if (!has("palm-oil-free")) unsure.push("palm oil (it often hides in derived ingredients)");
    }
    ["pork", "beef", "lamb", "chicken"].forEach(function (k) {
      if (!prefs[k] || !MEAT_TERMS[k].length) return;
      if (!a.hasList) return;
      var f = found(MEAT_TERMS[k]);
      if (f.length) bad.push("ingredients mention " + f.join(", ") + (f.indexOf("gelatin") !== -1 ? " (often from pork or beef)" : f.indexOf("tallow") !== -1 ? " (beef or sheep fat)" : ""));
    });
    if (prefs.alcohol && a.hasList) {
      var eth = its.some(function (x) { return /^(alcohol|alcohol denat|sd alcohol( \d+[a-z\-]*)?|ethanol|ethyl alcohol|denatured alcohol|alcohol \d+)$/.test(x.replace(/\s*-\s*/g, " ").replace(/\.$/, "")); }) ||
        findAll(lower, original, ["alcohol denat", "alcool denat", "sd alcohol", "ethyl alcohol", "ethanol", "denatured alcohol"]).length > 0;
      if (eth) bad.push("ingredients list alcohol (ethanol)");
    }
    if (prefs.dyes && a.hasList) {
      var dyes = [], m, re = /(^|[^a-z0-9])(ci[\s\-]*([1-7]\d{4})|(?:fd&c|d&c|fd and c|d and c)\s+[a-z]+\s+(?:no\.?\s*)?\d+)/g;
      while ((m = re.exec(lower))) {
        var code = m[3] ? Number(m[3]) : 0;
        /* CI 75xxx are natural colours, CI 77xxx minerals such as iron oxides and titanium dioxide */
        if (code && (code >= 75000 && code < 78000)) continue;
        dyes.push(tidy(original.slice(m.index + m[1].length, m.index + m[0].length)).replace(/^Ci/, "CI").replace(/^Fd&c/, "FD&C").replace(/^D&c/, "D&C"));
      }
      if (dyes.length) bad.push("has synthetic dyes (" + dyes.slice(0, 3).join(", ") + ")");
    }
    /* One "ingredients mention" line instead of several */
    var named = [], rest = [];
    bad.forEach(function (b) {
      var m = /^ingredients mention (.*)$/.exec(b);
      if (!m) { rest.push(b); return; }
      m[1].split(", ").forEach(function (n) { if (named.indexOf(n) === -1) named.push(n); });
    });
    if (named.length) rest.push("ingredients mention " + named.join(", "));
    return { bad: rest, unsure: unsure };
  }

  return { analyze: analyze, profile: profile, items: items, hasList: hasList, GROUPS: GROUPS, SKIN_PREFS: SKIN_PREFS };
});
