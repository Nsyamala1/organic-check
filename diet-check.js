/* Diet and faith check: vegan, vegetarian, halal and kosher, read from what Open Food Facts records about a product.
   Used by the page; tests load it in Node.
   Rules that keep it honest:
   - Halal and kosher are "certified" only when a certification label is recorded. Ingredients alone never make a product halal or kosher.
   - Ingredients that communities or certifiers rule on differently (gelatin, E471, carmine, rennet, flavorings made with alcohol...) are "doubtful",
     never decided either way.
   - Wording is neutral: it says what the record lists, not what anyone should do. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DietCheck = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var MODES = ["vegetarian", "vegan", "halal", "kosher"];
  var MODE_NAMES = { vegetarian: "Vegetarian", vegan: "Vegan", halal: "Halal", kosher: "Kosher" };

  /* Certification and diet labels, from the Open Food Facts labels taxonomy (children of en:halal, en:kosher, en:vegan, en:vegetarian).
     labels_tags normally carries the parent too, so the parent tag alone would do; the lists also give the certifier's short name. */
  var HALAL_LABELS = {
    "en:halal": "", "en:halal-food-authority": "HFA", "en:halal-monitoring-committee": "HMC", "en:halal-food-council-of-europe": "HFCE",
    "en:islamic-food-and-nutrition-council-of-america": "IFANCA", "en:islamic-food-and-nutrition-council-of-canada": "IFANCC",
    "en:eurohalal": "Eurohalal", "en:muslim-consumer-group": "Muslim Consumer Group", "en:muslim-council-international": "Muslim Council International",
    "en:junta-islamica": "Junta Islámica", "en:the-central-islamic-committee-of-thailand": "CICOT", "en:shandong-halal-certification-service": "Shandong Halal",
    "en:alraid-halal-research-and-certification-center": "Alraid", "fr:a-votre-service": "AVS", "fr:association-rituelle-de-la-grande-mosquee-de-lyon": "ARGML",
    "fr:association-culturelle-musulmane-d-ile-de-france": "ACMIF", "fr:controle-de-la-mosquee-d-evry-courcouronnes": "Mosquée d'Évry",
    "fr:societe-francaise-de-controle-de-viande-halal": "SFCVH", "fr:muslim-conseil-international": "Muslim Conseil International",
    "fr:centre-islamique-aachen": "Centre islamique d'Aix-la-Chapelle", "fr:halal-reunion": "Halal Réunion"
  };
  var KOSHER_LABELS = {
    "en:kosher": "", "en:orthodox-union-kosher": "OU", "en:organized-kashrut-kosher": "OK", "en:star-k-kosher": "Star-K", "en:star-d-kosher": "Star-D",
    "en:kof-k": "Kof-K", "en:crc-pareve": "cRc", "en:kashrut-division-of-the-london-beth-din": "KLBD", "en:kosher-lbd": "KLBD",
    "en:manchester-beth-din": "Manchester Beth Din", "en:mk-kosher": "MK", "en:cor-kosher": "COR", "en:kosher-check": "Kosher Check",
    "en:kosher-supervision-of-america": "KSA", "en:tablet-k-kosher": "Tablet-K", "en:kosher-parve": "", "en:magen-tzedek": "Magen Tzedek",
    "en:sephardi-kashrut-autority": "Sephardi Kashrut Authority", "en:union-of-orthodox-synagogues-of-south-africa": "UOS South Africa",
    "en:kosher-under-supervision-of-rabbi-weitman-tnuva": "Tnuva", "en:tav-hayosher": "", "fr:rabbi-schlesinger-strasbourg": "Rabbi Schlesinger",
    "hr:chief-rabbi-kotel-da-don": ""
  };
  /* en:tav-hayosher and en:magen-tzedek are ethics seals that sit under kosher in the taxonomy but don't certify kashrut by themselves */
  var KOSHER_NOT_CERT = ["en:tav-hayosher", "en:magen-tzedek"];
  var PARVE_LABELS = ["en:kosher-parve", "en:crc-pareve"];
  var VEGAN_LABELS = ["en:vegan", "en:the-vegan-society", "en:vegetarian-society-approved-vegan", "en:v-label-international-vegan", "en:vegan-action",
    "en:vegan-australia", "en:veganok", "en:certified-ivegan", "en:european-vegetarian-union-vegan", "en:eve-vegan", "en:vegecert-certified-vegan",
    "en:vege-project-vegan", "en:plamil-foods-vegan", "es:uve-vegano", "it:icea-vegan", "it:icea-bio-vegan", "it:vegan-cert", "it:qualita-vegetariana-vegan",
    "pl:viva-dla-wegetarian-i-wegan", "da:dansk-vegetarisk-forening-vegansk"];
  var VEGETARIAN_LABELS = ["en:vegetarian", "en:vegetarian-society", "en:v-label-international", "en:v-label-international-vegetarian",
    "en:european-vegetarian-union", "en:european-vegetarian-union-vegetarian", "en:european-vegetarian-union-lacto-vegetarian",
    "en:european-vegetarian-union-ovo-lacto-vegetarian", "en:european-vegetarian-union-ovo-vegetarian", "en:lacto-vegetarian", "en:ovo-lacto-vegetarian",
    "en:ovo-vegetarian", "en:vege-project", "en:vege-project-vegetarian", "en:green-dot-india", "it:icea-vegetariano", "it:icea-bio-vegetariano",
    "da:dansk-vegetarisk-forening", "da:dansk-vegetarisk-forening-vegetarisk"];
  var NON_VEG_LABELS = ["en:non-vegetarian", "en:brown-triangle-india"];

  /* What an ingredient means for each mode: "no" (the record lists it) or "doubtful" (views or sources differ). why: words shown after the name. */
  var KEYS = {
    pork:      { halal: "no", kosher: "no", vegetarian: "no", vegan: "no" },
    wine:      { halal: "no", kosher: ["doubtful", "grape products need kosher supervision"] },
    spirit:    { halal: "no" },
    alcohol:   { halal: ["doubtful", "views differ on alcohol used in flavorings"] },
    flavordrink: { halal: ["doubtful", "may be made with alcohol"] },
    vanillaext: { halal: ["doubtful", "usually made with alcohol"] },
    gelatin:   { halal: ["doubtful", "source not stated"], kosher: ["doubtful", "source not stated"], vegetarian: "no", vegan: "no" },
    beefgelatin: { halal: ["doubtful", "halal slaughter not confirmed"], kosher: ["doubtful", "needs kosher supervision"], vegetarian: "no", vegan: "no" },
    fishgelatin: { vegetarian: "no", vegan: "no" },
    carmine:   { halal: ["doubtful", "from insects, views differ"], kosher: ["doubtful", "from insects, most kosher agencies don't accept it"], vegetarian: "no", vegan: "no" },
    emulsifier: { halal: ["doubtful", "can come from animal fat"], kosher: ["doubtful", "can come from animal fat"], vegetarian: ["doubtful", "can come from animal fat"], vegan: ["doubtful", "can come from animal fat"] },
    bonephosphate: { halal: ["doubtful", "from animal bones"], kosher: ["doubtful", "from animal bones"], vegetarian: "no", vegan: "no" },
    cysteine:  { halal: ["doubtful", "can come from feathers or hair"], kosher: ["doubtful", "can come from feathers or hair"], vegetarian: ["doubtful", "can come from feathers or hair"], vegan: ["doubtful", "can come from feathers or hair"] },
    inosinate: { halal: ["doubtful", "can come from meat or fish"], kosher: ["doubtful", "can come from meat or fish"], vegetarian: ["doubtful", "can come from meat or fish"], vegan: ["doubtful", "can come from meat or fish"] },
    rennet:    { halal: ["doubtful", "can be animal rennet"], kosher: ["doubtful", "can be animal rennet"], vegetarian: ["doubtful", "can be animal rennet"], vegan: ["doubtful", "can be animal rennet"] },
    enzyme:    { halal: ["doubtful", "source not stated"], kosher: ["doubtful", "source not stated"], vegetarian: ["doubtful", "can come from animals"], vegan: ["doubtful", "can come from animals"] },
    animalrennet: { halal: ["doubtful", "source not stated"], kosher: ["doubtful", "needs kosher supervision"], vegetarian: "no", vegan: "no" },
    pepsin:    { halal: ["doubtful", "often from pigs"], kosher: ["doubtful", "often from pigs"], vegetarian: "no", vegan: "no" },
    cheese:    { halal: ["doubtful", "rennet not stated"], kosher: ["doubtful", "needs kosher supervision"], vegetarian: ["doubtful", "can be made with animal rennet"], vegan: "no" },
    meat:      { halal: ["doubtful", "halal slaughter not confirmed"], kosher: ["doubtful", "needs kosher supervision"], vegetarian: "no", vegan: "no" },
    nonkoshermeat: { kosher: "no", vegetarian: "no", vegan: "no" },
    shellfish: { halal: ["doubtful", "schools differ"], kosher: "no", vegetarian: "no", vegan: "no" },
    nonkosherfish: { kosher: "no", vegetarian: "no", vegan: "no" },
    fish:      { vegetarian: "no", vegan: "no" },
    dairy:     { vegan: "no" },
    egg:       { vegan: "no" },
    honey:     { vegan: "no" },
    shellac:   { vegan: "no" },
    lanolin:   { vegan: "no" },
    vitd3:     { vegan: ["doubtful", "usually from sheep's wool"] },
    flavor:    { halal: ["doubtful", "source not stated"], kosher: ["doubtful", "need kosher supervision"] }
  };

  /* Ingredient words: [key, regular expression source, name shown]. A name of "$" shows the word as written. Matched as whole words. */
  var TERMS = [
    ["pork", "pork|pig|pigs|swine|porcine|bacon|hams?|lard|lardons?|pancetta|prosciutto|chorizo|salami|pepperoni|mortadella|gammon|porc|jambon|saindoux|schwein\\w*|schinken|speck|cerdo|jam[oó]n|tocino|maiale|guanciale", "pork"],
    ["wine", "wines?|vin|vino|wein|brandy|cognac|armagnac|sherry|port wine|champagne|marsala|madeira|vermouth|grappa|kirsch|grape spirit", "$"],
    ["spirit", "beers?|bi[eè]re|bier|cerveza|ales?|lager|stout|rum|rhum|whisk(?:e)?y|bourbon|vodka|gin|tequila|liqueurs?|liquors?|liqueur|amaretto|sake|mirin|soju|cider|cidre|calvados|schnapps|ouzo|absinthe|alcoholic beverage", "$"],
    ["alcohol", "alcohol|ethanol|ethyl alcohol|alcool|alkohol", "alcohol"],
    ["vanillaext", "vanilla extract|extrait de vanille|extracto de vainilla", "vanilla extract"],
    ["fishgelatin", "fishgelatin", "fish gelatin"],
    ["beefgelatin", "beefgelatin", "beef gelatin"],
    ["gelatin", "gelatine?|g[eé]latine|gelatina|e ?441", "gelatin"],
    ["carmine", "carmine|carminic acid|cochineal|cochenille|carmin|e ?120", "carmine"],
    ["emulsifier", "mono[- ]*(?:(?:and|&|et|y|e|und)[- ]*)?di[- ]?glyc[eé]ri[dn][eo]s?(?: of fatty acids| d'acides gras| de [aá]cidos grasos)?|monoglycerides?|diglycerides?|glycerides? of fatty acids|e ?47[0-57][a-f]?|e ?48[1-3]|e ?49[1-5]|polysorbate ?\\d*|e ?43[2-6]|stearic acid|magnesium stearate|calcium stearate|e ?57[02]|sodium stearoyl lactylate|calcium stearoyl lactylate", "$"],
    ["emulsifier", "glycerine?|glycerol|e ?422", "$"],
    ["bonephosphate", "bone phosphate|e ?542|bone char|bone ash", "bone phosphate"],
    ["cysteine", "l[- ]?cysteine|cysteine|e ?920", "L-cysteine"],
    ["inosinate", "disodium inosinate|disodium guanylate|disodium 5'?-ribonucleotides?|disodium ribonucleotides|e ?63[15]|e ?627", "$"],
    ["animalrennet", "animal rennet|calf rennet|presure animale", "animal rennet"],
    ["rennet", "rennet|lipase|pr[eé]sure|lab|cuajo|caglio", "$"],
    ["enzyme", "enzymes?|enzyme preparations?|enzyme", "enzymes"],
    ["pepsin", "pepsin", "pepsin"],
    ["cheese", "cheeses?|fromage|queso|formaggio|k[aä]se|parmesan|cheddar|mozzarella|paneer", "$"],
    ["meat", "beef|veal|lamb|mutton|goat|chicken|turkey|duck|goose|venison|poultry|meats?|animal fat|beef fat|chicken fat|tallow|suet|dripping|bone broth|collagen|b[œo]e?uf|veau|agneau|poulet|volaille|dinde|canard|viande|rind\\w*|kalb\\w*|h[äa]e?hnchen|huhn|gefl[üu]e?gel|fleisch|ternera|vacuno|pollo|pavo|cordero|carne|manzo|agnello|tacchino", "$"],
    ["nonkoshermeat", "rabbit|hare|horse|horsemeat|frog|lapin|cheval", "$"],
    ["shellfish", "shrimps?|prawns?|crabs?|lobsters?|crayfish|crawfish|langoustines?|scallops?|mussels?|oysters?|clams?|squid|octopus|calamari|krill|cuttlefish|crustaceans?|molluscs?|mollusks?|crevettes?|gambas|moules|hu[iî]tres|camarones|oyster sauce", "$"],
    ["nonkosherfish", "eels?|catfish|sharks?|anguille", "$"],
    ["fish", "fish|anchov(?:y|ies)|tuna|salmon|cod|sardines?|mackerel|herring|tilapia|pollock|haddock|trout|bonito|katsuobushi|dashi|fish sauce|fish oil|poisson|pescado|pesce|thon|saumon", "$"],
    ["dairy", "milk|milks|whey|casein|caseinates?|sodium caseinate|lactose|butter|butterfat|buttermilk|buttercream|cream|ghee|yog(?:h)?urt|curd|lait|leche|latte|milch|beurre|cr[eè]me|lactos[ea]|lactosérum|petit-lait|suero de leche|mantequilla|burro|sahne|molke|quark|kefir|skyr", "$"],
    ["egg", "eggs?|egg whites?|egg yolks?|albumen|albumin|ovalbumin|lysozyme|e ?1105|œufs?|oeufs?|huevos?|uova|uovo|ei|eier|eigelb|eiweiß", "egg"],
    ["honey", "honey|miel|honig|miele|beeswax|e ?901|royal jelly|propolis", "$"],
    ["shellac", "shellac|e ?904|confectioner's glaze", "$"],
    ["lanolin", "lanolin|e ?913", "lanolin"],
    ["vitd3", "vitamin d3|cholecalciferol", "$"],
    ["flavor", "natural flavou?rs?|natural flavou?rings?|ar[oô]mes? naturels?|natural aromas?|aromas? naturales", "natural flavors"],
  ];
  /* Drink flavorings are read first and blanked out, so "rum flavouring" isn't also read as rum */
  var FLAVOR_DRINK_RE = /(^|[^a-z])((?:rum|brandy|wine|whisk(?:e)?y|bourbon|liqueur|amaretto|beer|sherry|cognac) (?:flavou?r(?:ing)?s?|extract|aroma|essence))(?![a-z])/g;
  var TERM_RE = TERMS.map(function (t) { return [t[0], new RegExp("(^|[^a-zÀ-ɏ0-9])(" + t[1] + ")(?![a-zÀ-ɏ0-9])", "g"), t[2]]; });

  /* Open Food Facts additive codes, for when the list itself isn't fetched or doesn't name them */
  var CODE_KEY = {
    e120: ["carmine", "E120 (carmine)"], e441: ["gelatin", "E441 (gelatin)"], e542: ["bonephosphate", "E542 (bone phosphate)"], e920: ["cysteine", "E920 (L-cysteine)"],
    e631: ["inosinate", "E631"], e627: ["inosinate", "E627"], e635: ["inosinate", "E635"], e422: ["emulsifier", "E422 (glycerol)"],
    e470a: ["emulsifier", "E470a"], e470b: ["emulsifier", "E470b"], e471: ["emulsifier", "E471 (mono- and diglycerides)"], e472a: ["emulsifier", "E472a"],
    e472b: ["emulsifier", "E472b"], e472c: ["emulsifier", "E472c"], e472d: ["emulsifier", "E472d"], e472e: ["emulsifier", "E472e"], e472f: ["emulsifier", "E472f"],
    e473: ["emulsifier", "E473"], e474: ["emulsifier", "E474"], e475: ["emulsifier", "E475"], e477: ["emulsifier", "E477"], e481: ["emulsifier", "E481"],
    e482: ["emulsifier", "E482"], e483: ["emulsifier", "E483"], e491: ["emulsifier", "E491"], e492: ["emulsifier", "E492"], e493: ["emulsifier", "E493"],
    e494: ["emulsifier", "E494"], e495: ["emulsifier", "E495"], e432: ["emulsifier", "E432"], e433: ["emulsifier", "E433"], e434: ["emulsifier", "E434"],
    e435: ["emulsifier", "E435"], e436: ["emulsifier", "E436"], e570: ["emulsifier", "E570"], e572: ["emulsifier", "E572"],
    e901: ["honey", "E901 (beeswax)"], e904: ["shellac", "E904 (shellac)"], e913: ["lanolin", "E913 (lanolin)"], e1105: ["egg", "E1105 (lysozyme, from egg)"]
  };
  /* Emulsifiers and glycerin said to be from plants don't count */
  var PLANT_WORD = "(?:veget\\w*|plant|palm|soy|soya|soja|sunflower|rapeseed|canola|coconut|v[eé]g[eé]tale?s?|pflanzl\\w*|non[- ]?animal)";
  /* "vegetable mono- and diglycerides", or "E471 (vegetable)", "glycerin of plant origin"; a separate ingredient after a comma doesn't count */
  var PLANT_BEFORE = new RegExp(PLANT_WORD + "[\\s-]*$");
  var PLANT_AFTER = new RegExp("^\\s*(?:\\(|\\[|of |from |de |d'origine |aus |-)\\s*(?:from |of |de )?(?:[a-z]+ )?" + PLANT_WORD);

  function clean(text) {
    var t = " " + String(text || "").toLowerCase().replace(/[_*]/g, " ").replace(/\s+/g, " ") + " ";
    /* "may contain" and factory warnings are about traces, not ingredients */
    t = t.replace(/(may contain|can contain|may also contain|made in a (?:factory|facility)|made on (?:shared )?(?:equipment|lines)|produced in a (?:factory|facility)|manufactured (?:in|on)|processed in|packed in a|peut contenir|traces? (?:de|of|possibles?)|kann spuren|puede contener|pu[oò] contenere)[^.;]*/g, " ");
    /* Vinegars are not drinks */
    t = t.replace(/(?:(?:red|white|rice|sherry|balsamic|apple|malt|champagne|grape)\s+)*(?:wine|cider|sherry|champagne|beer|malt|rice wine|rice)\s+vinegars?/g, " vinegar ")
      .replace(/vinaigre de (?:vin|cidre|x[ée]r[èe]s)/g, " vinaigre ").replace(/vinagre de (?:vino|jerez|manzana)/g, " vinagre ").replace(/aceto (?:di vino|balsamico)/g, " aceto ")
      .replace(/apple cider(?! vinegar)/g, " apple juice ");
    /* Words that look like animal or drink words but aren't */
    t = t.replace(/(^|[^a-z])(?:coconut|almond|oat|soy|soya|rice|cashew|hazelnut|pea|plant|nut|hemp|macadamia|vegetable|tiger ?nut)[- ](?:milk|drink|cream|butter|yog(?:h)?urt|cheese)/g, "$1plantbased ")
      .replace(/(^|[^a-z])(?:peanut|cocoa|cacao|shea|nut|almond|cashew|apple|sunflower(?: seed)?|seed|mango|kokum|illipe|sal|vegetable) butter/g, "$1plantbased ")
      .replace(/cream of tartar|ice[- ]cream cone|milk thistle|butternut(?: squash)?|butter beans?|butterfly pea|cream crackers?|creamed coconut|cr[eè]me de cassis|nata de coco|lamb'?s lettuce|beef(?:steak)? tomato(?:es)?|glycerol esters? of (?:wood )?rosin|coconut meat|bean curd/g, " other ")
      .replace(/(?:goat|sheep|ewe|buffalo|cow|camel)(?:'s)?\s+(?:milk|cheese|butter|yog(?:h)?urt|cream|whey)/g, " milk ")
      .replace(/(?:cocoa|chocolate|cacao) liquor/g, " cocoa mass ").replace(/(?:root|ginger) beer/g, " soda ").replace(/bourbon vanilla|vanilla bourbon/g, " vanilla ")
      .replace(/(?:sugar|fatty|cetyl|cetearyl|stearyl|polyvinyl|benzyl) alcohols?/g, " other ").replace(/egg ?plants?|nutmeg/g, " other ")
      .replace(/(?:non[- ]?animal|microbial|vegetable|vegetarian|plant|fungal|bacterial)\s+(?:rennet|enzymes?|coagulant)/g, " plantenzyme ")
      .replace(/(?:fish|marine)\s+gelatine?/g, " fishgelatin ").replace(/(?:beef|bovine|veal)\s+gelatine?/g, " beefgelatin ")
      .replace(/(turkey|beef|chicken)\s+(?:pepperoni|salami|bacon|ham|chorizo|mortadella)/g, " $1 ")
      .replace(/halal\s+(?:pepperoni|salami|bacon|ham|chorizo|sausages?|mortadella)/g, " halal meat ")
      .replace(/(?:veggie|vegetarian|vegan|plant[- ]based)\s+(?:pepperoni|salami|bacon|ham|chorizo|sausages?|mortadella)/g, " plantbased ")
      .replace(/(?:vegan|vegetarian|plant[- ]based|imitation|veggie)\s+(?:cheese|meat|chicken|beef|burger|mince|sausages?)/g, " plantbased ");
    /* "Free from milk", "no pork", "gelatin-free" */
    t = t.replace(/(?:^|[^a-z])(?:no|non|without|free from|free of|sans|ohne|sin|senza)\s+(?:added\s+)?([a-zÀ-ɏ]+)/g, " ").replace(/[a-zÀ-ɏ]+[- ]free(?![a-z])/g, " ");
    return t;
  }

  /* Words qualified by "halal" or "kosher" in the list itself, e.g. "halal beef"; they count for neither the doubt nor the certificate */
  function qualified(raw, word) {
    var re = new RegExp("(?:^|[^a-z])" + word + "(?:[- ]certified)?\\s+([a-zÀ-ɏ]+)", "g"), out = {}, m;
    var s = clean(raw);
    while ((m = re.exec(s))) out[m[1]] = 1;
    return out;
  }

  /* All ingredient hits: { key: [names...] } */
  function scan(p) {
    var raw = p.ingredients_text || p.ingredients_text_en || "";
    var t = clean(raw), hits = {}, plantOk = {};
    var add = function (k, name) { hits[k] = hits[k] || []; if (hits[k].indexOf(name) === -1) hits[k].push(name); };
    t = t.replace(FLAVOR_DRINK_RE, function (all, pre, word) { add("flavordrink", word); return pre + " "; });
    TERM_RE.forEach(function (tr) {
      tr[1].lastIndex = 0;
      var m;
      while ((m = tr[1].exec(t))) {
        var word = m[2].replace(/\s+/g, " ").trim(), at = m.index + m[1].length;
        if (tr[0] === "emulsifier" && (PLANT_BEFORE.test(t.slice(Math.max(0, at - 24), at)) || PLANT_AFTER.test(t.slice(at + m[2].length, at + m[2].length + 45)))) { plantOk.emulsifier = 1; continue; }
        if (tr[0] === "rennet" && word === "lab" && !/k[aä]se|fromage|cheese/.test(t)) continue;
        if (tr[0] === "egg" && word === "ei" && !/zutaten|eier|milch/.test(t)) continue;
        add(tr[0], tr[2] !== "$" ? tr[2] : /^e ?\d/.test(word) ? word.replace(/\s/g, "").toUpperCase() : word);
      }
    });
    (p.additives_tags || []).forEach(function (tag) {
      var c = String(tag).replace(/^[a-z]{2}:/, "").toLowerCase(), k = CODE_KEY[c];
      if (!k) { var base = c.replace(/^(e\d+)[a-z]*$/, "$1"); k = CODE_KEY[base]; }
      if (!k || plantOk[k[0]]) return;
      if (hits[k[0]] && hits[k[0]].length) return; /* already named from the list */
      add(k[0], k[1]);
    });
    var all = (p.allergens_tags || []).join(" ");
    if (/en:milk/.test(all) && !hits.dairy) add("dairy", "milk");
    if (/en:eggs/.test(all) && !hits.egg) add("egg", "egg");
    if (/en:crustaceans/.test(all) && !hits.shellfish) add("shellfish", "crustaceans");
    if (/en:molluscs/.test(all) && !hits.shellfish) add("shellfish", "molluscs");
    if (/en:fish/.test(all) && !hits.fish && !hits.fishgelatin) add("fish", "fish");
    return { hits: hits, hasList: !!String(raw).trim() };
  }

  function labelsOf(p) { return (p.labels_tags || []).map(function (t) { return String(t).toLowerCase(); }); }
  function anyIn(list, set) { return list.some(function (t) { return set.indexOf(t) !== -1; }); }
  function certNames(labels, table) {
    var names = [];
    labels.forEach(function (t) { if (table[t] && names.indexOf(table[t]) === -1) names.push(table[t]); });
    return names;
  }
  function joinAnd(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* What the hits mean for one mode: { no: ["pork"], doubtful: ["gelatin (source not stated)"] } */
  function judge(mode, hits, skip) {
    var no = [], doubt = [];
    Object.keys(KEYS).forEach(function (k) {
      var rule = KEYS[k][mode];
      if (!rule || !hits[k]) return;
      var names = hits[k].filter(function (n) { return !skip[n]; });
      if (!names.length) return;
      if (rule === "no") names.forEach(function (n) { if (no.indexOf(n) === -1) no.push(n); });
      else doubt.push(names.slice(0, 2).join(", ") + " (" + rule[1] + ")");
    });
    return { no: no, doubt: doubt };
  }

  function result(mode, status, title, text, extra) {
    var tone = { yes: "good", certified: "good", no: "bad", doubtful: "mid", clear: "", unknown: "unk" }[status];
    var r = { mode: mode, name: MODE_NAMES[mode], status: status, tone: tone, title: title, text: text };
    if (extra) Object.keys(extra).forEach(function (k) { r[k] = extra[k]; });
    return r;
  }

  /* Vegan and vegetarian: Open Food Facts' own reading of the ingredients first, labels second, our word list to name the reason */
  function vegCheck(mode, p, s, labels, opts) {
    var tags = (p.ingredients_analysis_tags || []).map(String);
    var has = function (t) { return tags.indexOf("en:" + t) !== -1; };
    var vegan = mode === "vegan";
    var j = judge(mode, s.hits, {});
    var india = opts.country === "in";
    if (!vegan && india && s.hits.egg) j.no.push("egg");
    /* Contributors sometimes type labels outside the taxonomy, e.g. "de:Vegano" */
    var looseVegan = labels.some(function (t) { return /^[a-z]{2}:(vegan|vegano|vegana|v[ée]g[ée]talien|veganer?)$/i.test(t); });
    var looseVeg = labels.some(function (t) { return /^[a-z]{2}:(vegetarian|vegetariano|vegetariana|v[ée]g[ée]tarien|vegetarisch)$/i.test(t); });
    var labelYes = vegan ? anyIn(labels, VEGAN_LABELS) || looseVegan : anyIn(labels, VEGETARIAN_LABELS) || anyIn(labels, VEGAN_LABELS) || looseVeg || looseVegan;
    var labelNo = vegan ? labels.indexOf("en:non-vegan") !== -1 || anyIn(labels, NON_VEG_LABELS) : anyIn(labels, NON_VEG_LABELS);
    var offNo = has(vegan ? "non-vegan" : "non-vegetarian"), offYes = vegan ? has("vegan") : has("vegetarian") || has("vegan");
    var offMaybe = has(vegan ? "maybe-vegan" : "maybe-vegetarian");
    var word = vegan ? "vegan" : "vegetarian";
    var eggNote = !vegan && india && s.hits.egg ? " India's green vegetarian mark doesn't allow egg." : "";
    if (labelNo) return result(mode, "no", "Not " + word, labels.indexOf("en:brown-triangle-india") !== -1 ? "The pack's brown non-vegetarian mark is recorded." : labels.indexOf("en:non-" + word) !== -1 ? "A non-" + word + " label is recorded." : "A non-vegetarian label is recorded.");
    if (eggNote && !labelYes) return result(mode, "no", "Not " + word, "Lists " + joinAnd(j.no.slice(0, 3)) + "." + eggNote);
    if ((labelYes || offYes) && j.no.length)
      return result(mode, "doubtful", "Check the pack", (labelYes ? "A " + word + " label is recorded" : "Open Food Facts reads it as " + word) + ", but the ingredients mention " + joinAnd(j.no.slice(0, 3)) + "." + eggNote);
    if (labelYes) return result(mode, "yes", cap(word) + " label", (labels.indexOf("en:green-dot-india") !== -1 && !vegan ? "The pack's green vegetarian mark is recorded." : "A " + word + " label is recorded for this product."));
    if (j.no.length) return result(mode, "no", "Not " + word, "Lists " + joinAnd(j.no.slice(0, 3)) + ".");
    if (offNo) return result(mode, "no", "Not " + word, "Open Food Facts reads at least one ingredient as animal-based" + (vegan ? "" : " (meat, fish or similar)") + ".");
    if (offYes) return result(mode, "yes", cap(word), "Open Food Facts reads every ingredient as " + (vegan ? "plant-based" : "vegetarian") + ". Not a certification.");
    if (j.doubt.length) return result(mode, "doubtful", "Not sure", cap(joinAnd(j.doubt.slice(0, 3))) + ".");
    if (offMaybe) return result(mode, "doubtful", "Not sure", "Some ingredients can come from animals or plants, and the list doesn't say which.");
    if (s.hasList) return result(mode, "clear", "Nothing animal-based spotted", "From the ingredient list only. Not a certification.");
    return result(mode, "unknown", "Unknown", "The database has no ingredient list to check.");
  }

  /* Halal and kosher: certified only from a recorded certification label; otherwise no, doubtful, clear or unknown */
  function faithCheck(mode, p, s, labels, opts) {
    var halal = mode === "halal";
    var table = halal ? HALAL_LABELS : KOSHER_LABELS;
    var certLabels = labels.filter(function (t) {
      if (KOSHER_NOT_CERT.indexOf(t) !== -1 && !halal) return false;
      if (table.hasOwnProperty(t)) return true;
      /* Labels outside the taxonomy, e.g. "xx:halal-certified" or "en:kosher-dairy" */
      return halal ? /(^|[:-])(halal|hallal)([-]|$)/i.test(t) && !/(no|non|not)-halal/i.test(t) : /(^|[:-])(kosher|kasher|kascher|casher|koscher|pareve|parve)([-]|$)/i.test(t) && !/(no|non|not)-kosher/i.test(t);
    });
    var certified = certLabels.length > 0;
    var names = certNames(certLabels, table);
    var skip = qualified(p.ingredients_text, mode);
    var j = judge(mode, s.hits, skip);
    if (!halal && s.hits.meat && s.hits.dairy && !skip[s.hits.meat[0]]) j.no.push("both meat and dairy, which kosher rules don't combine");
    if (halal && (opts.alcoholic || labels.indexOf("en:contains-alcohol") !== -1)) j.no.unshift(opts.alcoholic ? "alcohol (it's an alcoholic drink)" : "alcohol");
    var word = halal ? "halal" : "kosher";
    var parve = !halal && anyIn(labels, PARVE_LABELS);
    var who = names.length ? " (" + names.join(", ") + ")" : "";
    if (certified && j.no.length)
      return result(mode, "doubtful", "Check the pack", "A " + word + " label" + who + " is recorded, but the ingredients mention " + joinAnd(j.no.slice(0, 2)) + ". One of the two records is likely wrong.", { certified: true });
    if (certified)
      return result(mode, "certified", cap(word) + " label recorded", "Contributors recorded a " + word + " certification label" + who + (parve ? ", marked parve (no meat or dairy)" : "") + ". Look for the logo on the pack.", { certified: true, certifiers: names });
    if (halal && opts.alcoholic) return result(mode, "no", "Not halal", "It's an alcoholic drink.");
    if (j.no.length) return result(mode, "no", "Not " + word, "Lists " + joinAnd(j.no.slice(0, 3)) + ".");
    if (j.doubt.length) return result(mode, "doubtful", "Doubtful, check with the maker", "No " + word + " label is recorded, and the list has " + joinAnd(j.doubt.slice(0, 3)) + ".");
    var mention = Object.keys(skip).length ? " The ingredient list mentions " + word + ", but no certification label is recorded." : "";
    if (s.hasList) return result(mode, "clear", "Not certified", "No " + word + " label is recorded and nothing in the ingredient list is flagged, but that alone doesn't make it " + word + "." + mention);
    return result(mode, "unknown", "Not certified, no list", "No " + word + " label is recorded and the database has no ingredient list to check.");
  }

  /* p: an Open Food Facts product. opts: { country: "us" | "gb" | "in" | "au", alcoholic: true for alcoholic drinks } */
  function check(p, mode, opts) {
    opts = opts || {};
    var s = scan(p || {}), labels = labelsOf(p || {});
    if (mode === "vegan" || mode === "vegetarian") return vegCheck(mode, p || {}, s, labels, opts);
    if (mode === "halal" || mode === "kosher") return faithCheck(mode, p || {}, s, labels, opts);
    return null;
  }
  function checkAll(p, modes, opts) {
    return MODES.filter(function (m) { return modes.indexOf(m) !== -1; }).map(function (m) { return check(p, m, opts); });
  }

  return { check: check, checkAll: checkAll, scan: scan, clean: clean, MODES: MODES, MODE_NAMES: MODE_NAMES };
});
