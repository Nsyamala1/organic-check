/* Real Open Food Facts records (saved Dec 2026) run through DietCheck.
   Run: node test/diet-products.test.js */
var D = require("../diet-check.js");
var fx = require("./fixtures/off-products.json");
var ALC = /en:(alcoholic-beverages|beers|wines|spirits|ciders|liqueurs|sakes)\b/;

/* code -> [vegetarian, vegan, halal, kosher] */
var EXPECT = {
  "50184453":      ["yes", "yes", "certified", "doubtful"],   // Marmite: vegan + HFA halal labels
  "0028400516464": ["doubtful", "no", "doubtful", "doubtful"], // Doritos: cheese, enzymes, inosinate
  "0013764027053": ["doubtful", "doubtful", "doubtful", "certified"], // Dave's bread: OU kosher, enzymes
  "5410126716016": ["yes", "yes", "clear", "clear"],          // Biscoff
  "0071871548601": ["no", "no", "doubtful", "doubtful"],      // turkey bacon, no certification
  "5053990167807": ["yes", "yes", "certified", "doubtful"],   // Pringles Original
  "5053990161966": ["no", "no", "certified", "doubtful"],     // Pringles Texas BBQ: halal, non-veg label
  "0096619483556": ["yes", "no", "clear", "certified"],       // Kirkland yogurt: OU
  "8076800195057": ["yes", "doubtful", "certified", "clear"], // Barilla spaghetti (India green dot, HFCE)
  "07289149":      ["clear", "clear", "no", "clear"],         // beer
  "0051500255162": ["doubtful", "doubtful", "doubtful", "certified"], // Jif: mono and diglycerides
  "7622202225512": ["yes", "clear", "clear", "clear"],        // Oreo India: green dot
  "80177173":      ["yes", "no", "clear", "clear"],           // Nutella India
  "0096619194261": ["yes", "yes", "clear", "certified"],      // Kirkland granola
  "8801073116467": ["doubtful", "doubtful", "certified", "doubtful"], // Buldak: halal label, E422/E631
  "4056489810612": ["no", "no", "no", "no"],                  // pork sausages
  "8076802085981": ["yes", "yes", "certified", "certified"],  // Barilla Fusilli
  "3017624010701": ["clear", "no", "clear", "clear"],         // Nutella UK
  "0079200060688": ["no", "no", "doubtful", "doubtful"],      // gelatin + carmine
  "0041420081309": ["no", "no", "doubtful", "doubtful"]       // gelatin
};

var pass = 0, fail = 0;
fx.forEach(function (f) {
  var p = Object.assign({}, f, { labels_tags: f.labels || [], categories_tags: f.categories || [], allergens_tags: f.allergens || [], traces_tags: f.traces || [] });
  var opts = { country: f.country, alcoholic: ALC.test((f.categories || []).join(" ")) };
  var want = EXPECT[f.code];
  if (!want) { console.log("no expectation for " + f.code); fail++; return; }
  D.MODES.forEach(function (m, i) {
    var r = D.check(p, m, opts);
    if (r.status === want[i]) pass++;
    else { fail++; console.log("FAIL " + f.product_name + " " + m + ": got " + r.status + " (" + r.text + "), want " + want[i]); }
    /* Halal and kosher may only say certified when a label is recorded */
    if ((m === "halal" || m === "kosher") && r.status === "certified" && !(r.certified)) { fail++; console.log("FAIL certified without label: " + f.code); }
  });
});
console.log(pass + "/" + (pass + fail) + " passed");
process.exit(fail ? 1 : 0);
