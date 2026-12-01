#!/usr/bin/env node
/** Load typo / official-match functions from index.html (no browser). */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const htmlPath = path.join(__dirname, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) {
  console.error("No <script> in index.html");
  process.exit(1);
}
const context = {
  document: {
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => ({
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {},
      appendChild() {}
    }),
    body: { appendChild() {}, removeChild() {} }
  },
  window: { showDirectoryPicker: undefined },
  alert: () => {},
  console,
  setTimeout,
  clearTimeout
};
vm.createContext(context);
vm.runInContext(m[1], context);
const {
  findTyposInText,
  collectAllTypos,
  parsePhotos,
  parseTrees,
  parseExcelLines,
  suggestOfficialDesc,
  isOfficialExact,
  isOfficialPItem,
  resolveOfficialName,
  officialPFlags,
  listTreesMissingP,
  treeHasOfficialP
} = context;

let failed = 0;
function assert(name, cond, extra) {
  if (cond) {
    console.log("ok  " + name);
  } else {
    failed++;
    console.log("FAIL  " + name + (extra ? "  " + extra : ""));
  }
}
function typoWords(hits) {
  return (hits || []).map((h) => String(h.word || "").toLowerCase());
}
function hasTypoWord(hits, word) {
  const w = String(word).toLowerCase();
  return typoWords(hits).includes(w);
}
function suggestionFor(hits, word) {
  const w = String(word).toLowerCase();
  const h = (hits || []).find((x) => String(x.word || "").toLowerCase() === w);
  return h ? h.suggestion : null;
}

// Official Epicormics must never appear as a typo hit
["Epicormics", "epicormics", "EPICORMICS", "Epicormics  "].forEach((s) => {
  const h = findTyposInText(s);
  assert("exact typo skip: " + JSON.stringify(s), h.length === 0, JSON.stringify(h));
});
assert("isOfficialExact Epicormics", isOfficialExact("Epicormics"));
assert(
  "suggestOfficialDesc exact Epicormics is null",
  suggestOfficialDesc("Epicormics") == null
);
assert(
  "suggestOfficialDesc Epicormic → Epicormics",
  suggestOfficialDesc("Epicormic") === "Epicormics"
);

// Real near-misses still flagged; prefer official wording
let h = findTyposInText("Epicromics");
assert("Epicromics still typo", hasTypoWord(h, "Epicromics"), JSON.stringify(h));
assert(
  "Epicromics suggests Epicormics",
  (suggestionFor(h, "Epicromics") || "").toLowerCase() === "epicormics",
  JSON.stringify(h)
);
h = findTyposInText("Epicormicss");
assert("Epicormicss still typo", hasTypoWord(h, "Epicormicss"), JSON.stringify(h));
assert(
  "Epicormicss suggests Epicormics",
  (suggestionFor(h, "Epicormicss") || "").toLowerCase() === "epicormics",
  JSON.stringify(h)
);

// Filename + Excel collection: exact official not listed; real typo still is
const A = parseTrees("TG-T0001\n", false);
const P = parsePhotos(
  "TG-T0001_Epicormics.jpg\nTG-T0001_Epicromics.jpg\n",
  false,
  true
);
const excel = parseExcelLines("TG-T0001\tEpicormics\n", false);
const typos = collectAllTypos(A, P, excel, false);
const exactHits = typos.filter((t) => {
  const blob = [t.word, t.text, t.suggestion].join(" ");
  return /epicormics/i.test(blob) && !/epicromics/i.test(t.word || "") && !/epicromics/i.test(t.text || "");
});
assert(
  "TG-T0001_Epicormics.jpg / Excel Epicormics not in typo list",
  exactHits.length === 0,
  JSON.stringify(typos)
);
const realHits = typos.filter((t) => /epicromics/i.test(t.word || "") || /epicromics/i.test(t.text || ""));
assert(
  "TG-T0001_Epicromics.jpg still typo",
  realHits.length >= 1 && realHits.every((t) => /epicormics/i.test(t.suggestion || "")),
  JSON.stringify(typos)
);

// Official singular/plural pair should not be typo-flagged
assert("Broken branches not typo", findTyposInText("Broken branches").length === 0, JSON.stringify(findTyposInText("Broken branches")));
assert("Broken branch not typo", findTyposInText("Broken branch").length === 0);

// Existing typo rules still work
h = findTyposInText("Co-domiannt branches");
assert("Co-domiannt flagged", hasTypoWord(h, "Co-domiannt"), JSON.stringify(h));
h = findTyposInText("Poor tapper");
assert("tapper→taper", (suggestionFor(h, "tapper") || "").toLowerCase() === "taper", JSON.stringify(h));
h = findTyposInText("embeded metal");
assert("embeded→embedded", (suggestionFor(h, "embeded") || "").toLowerCase() === "embedded", JSON.stringify(h));
h = findTyposInText("Witled crown");
assert("Witled→wilted", (suggestionFor(h, "Witled") || "").toLowerCase() === "wilted", JSON.stringify(h));
h = findTyposInText("within included bark");
assert("within included bark phrase", h.some((x) => /with included bark/i.test(x.suggestion)), JSON.stringify(h));
h = findTyposInText("Within construction site");
assert(
  "Within construction site NOT typo",
  !h.some((x) => /within/i.test(x.word) && /with$/i.test(x.suggestion || "")),
  JSON.stringify(h)
);
h = findTyposInText("Wilted crowns");
assert("Wilted crowns NOT typo", h.length === 0, JSON.stringify(h));
h = findTyposInText("Wilting");
assert(
  "Wilting not typo of wilted",
  !h.some((x) => x.word.toLowerCase() === "wilting" && (x.suggestion || "").toLowerCase() === "wilted"),
  JSON.stringify(h)
);
h = findTyposInText("Leaning  with   decay");
assert("double spaces alone not typo", h.length === 0, JSON.stringify(h));
h = findTyposInText("spa flow");
assert("spa flow→Sap flow", h.some((x) => /sap flow/i.test(x.suggestion)), JSON.stringify(h));
h = findTyposInText("tree base");
assert("tree base→Trunk base", h.some((x) => /trunk base/i.test(x.suggestion)), JSON.stringify(h));
h = findTyposInText("Trunk base");
assert("Trunk base not typo", h.length === 0, JSON.stringify(h));
h = findTyposInText("codominant");
assert("codominant still maps to co-dominant", /co-dominant/i.test(suggestionFor(h, "codominant") || ""), JSON.stringify(h));

// Every official description must produce zero typo hits and no 類似表內 suggestion
const officialAudit = vm.runInContext(`(function(){
  const typoHits=[], nearHits=[];
  OFFICIAL_DEFECTS.forEach(d=>{
    const h=findTyposInText(d);
    if(h.length) typoHits.push({d,h});
    const s=suggestOfficialDesc(d);
    if(s) nearHits.push({d,s});
  });
  return {n:OFFICIAL_DEFECTS.length, typoHits, nearHits};
})()`, context);
assert("official list count 190", officialAudit.n===190, String(officialAudit.n));
assert("no official description in typo list", officialAudit.typoHits.length===0, JSON.stringify(officialAudit.typoHits));
assert("no official description in 類似表內", officialAudit.nearHits.length===0, JSON.stringify(officialAudit.nearHits));
assert("V-shaped official phrase not typo", findTyposInText("V-shaped crotch with included bark").length===0, JSON.stringify(findTyposInText("V-shaped crotch with included bark")));


// Renamed official wording: old names are not official; suggest the new official form
const RENAMES = [
  ["Bee hive", "Beehive"],
  ["Crooks", "Crooked"],
  ["Cross branches", "Crossing branches"],
  ["Cross trunks", "Crossing trunks"],
  ["Invisible root flare", "No visible root flare"],
  ["Lion tailing", "Lion's tailing"],
  ["Over-extending branch", "Overextended branch"],
  ["Leader broken", "Broken leader"],
  ["Branch topped", "Topped branch"],
  ["Trunk conflict with railing", "Trunk in conflict with railing"],
  ["Termite track live termite", "Termite track with live termite"],
  ["Burls", "Burl"],
  ["Exposed root", "Exposed roots"]
];
RENAMES.forEach(([oldName, official]) => {
  assert("old name not exact official: " + oldName, !isOfficialExact(oldName));
  assert(
    "suggestOfficialDesc " + oldName + " → " + official,
    suggestOfficialDesc(oldName) === official,
    String(suggestOfficialDesc(oldName))
  );
  assert("new official exact: " + official, isOfficialExact(official));
  assert(
    "suggestOfficialDesc exact " + official + " is null",
    suggestOfficialDesc(official) == null
  );
  assert(
    official + " not typo",
    findTyposInText(official).length === 0,
    JSON.stringify(findTyposInText(official))
  );
});
// Case-only official wording is still exact (not typo / not 類似表內)
assert("Borer Frass is exact official (case-insensitive)", isOfficialExact("Borer Frass"));
assert("suggestOfficialDesc Borer Frass is null", suggestOfficialDesc("Borer Frass") == null);
assert("Borer Frass not typo", findTyposInText("Borer Frass").length === 0);
assert("Borer frass official exact", isOfficialExact("Borer frass"));

// Both spaced and one-word deadwood forms are official
assert("Exposed dead wood on trunk official", isOfficialExact("Exposed dead wood on trunk"));
assert("Exposed deadwood on trunk official", isOfficialExact("Exposed deadwood on trunk"));
assert("suggest Exposed dead wood on trunk null", suggestOfficialDesc("Exposed dead wood on trunk") == null);
assert("suggest Exposed deadwood on trunk null", suggestOfficialDesc("Exposed deadwood on trunk") == null);

// Underscore official phrase and tree-id phrase stay official
assert("Dead branch_close up official", isOfficialExact("Dead branch_close up"));
assert("suggest Dead branch_close up null", suggestOfficialDesc("Dead branch_close up") == null);
assert("Strangled by TG-T0797 official", isOfficialExact("Strangled by TG-T0797"));
assert("suggest Strangled by TG-T0797 null", suggestOfficialDesc("Strangled by TG-T0797") == null);
assert("Strangled by TG-T0797 not typo", findTyposInText("Strangled by TG-T0797").length === 0);

// Official singular/plural pair: Crossing trunks / Crossing trunk
assert("Crossing trunks official", isOfficialExact("Crossing trunks"));
assert("Crossing trunk official", isOfficialExact("Crossing trunk"));
assert("Crossing trunks not typo", findTyposInText("Crossing trunks").length === 0);
assert("Crossing trunk not typo", findTyposInText("Crossing trunk").length === 0);
assert("suggest Crossing trunks null", suggestOfficialDesc("Crossing trunks") == null);
assert("suggest Crossing trunk null", suggestOfficialDesc("Crossing trunk") == null);

// Near-miss still suggests official wording
assert("Bee hive typo suggests Beehive", findTyposInText("Bee hive").some((x) => /beehive/i.test(x.suggestion)), JSON.stringify(findTyposInText("Bee hive")));
h = findTyposInText("Beehivve");
assert("Beehivve still typo or near official", h.length > 0 || suggestOfficialDesc("Beehivve") === "Beehive", JSON.stringify(h) + " sug=" + suggestOfficialDesc("Beehivve"));
assert("Beehivve suggests Beehive", suggestOfficialDesc("Beehivve") === "Beehive" || (suggestionFor(h, "Beehivve") || "").toLowerCase() === "beehive", "sug=" + suggestOfficialDesc("Beehivve") + " " + JSON.stringify(h));


// Official P flags: exact official only; typo / near-match / standard angles do not count
assert("Burl official exact", isOfficialExact("Burl"));
assert("Exposed roots official exact", isOfficialExact("Exposed roots"));
assert("Burls not official exact", !isOfficialExact("Burls"));
assert("Exposed root not official exact", !isOfficialExact("Exposed root"));
assert("resolveOfficialName Cavity_on_trunk", resolveOfficialName("Cavity_on_trunk") === "Cavity on trunk");
assert("isOfficialPItem Cavity on trunk", isOfficialPItem("Cavity on trunk"));
assert("isOfficialPItem Cavity_on_trunk", isOfficialPItem("Cavity_on_trunk"));
assert("isOfficialPItem Dead branch false", !isOfficialPItem("Dead branch"));
assert("isOfficialPItem Epicormics false", !isOfficialPItem("Epicormics"));
assert("isOfficialPItem Beehive false", !isOfficialPItem("Beehive"));
assert("isOfficialPItem Crossing trunks", isOfficialPItem("Crossing trunks"));
assert("isOfficialPItem Crossing trunk false", !isOfficialPItem("Crossing trunk"));
assert("isOfficialPItem Tag false", !isOfficialPItem("Tag"));
assert("isOfficialPItem Whole view false", !isOfficialPItem("Whole view"));
assert("isOfficialPItem Trunk base false", !isOfficialPItem("Trunk base"));
assert("isOfficialPItem Crown false", !isOfficialPItem("Crown"));
assert("isOfficialPItem typo Burls false", !isOfficialPItem("Burls"));
assert("isOfficialPItem typo Exposed root false", !isOfficialPItem("Exposed root"));
assert("officialPFlags Cavity on trunk structure", officialPFlags("Cavity on trunk").structure === true && officialPFlags("Cavity on trunk").health === false && officialPFlags("Cavity on trunk").form === false);

const pAudit = vm.runInContext(`(function(){
  let h=0,s=0,f=0,any=0;
  OFFICIAL_DEFECTS.forEach(d=>{
    const p=OFFICIAL_DEFECT_P[d]||"";
    if(p.indexOf("H")>=0) h++;
    if(p.indexOf("S")>=0) s++;
    if(p.indexOf("F")>=0) f++;
    if(p) any++;
  });
  const unknown=Object.keys(OFFICIAL_DEFECT_P).filter(k=>!isOfficialExact(k));
  return {h,s,f,any,unknown,n:OFFICIAL_DEFECTS.length};
})()`, context);
assert("official list still 190 with P map", pAudit.n===190, String(pAudit.n));
assert("P counts Health 26 Structure 75 Form 34 any 103", pAudit.h===26 && pAudit.s===75 && pAudit.f===34 && pAudit.any===103, JSON.stringify(pAudit));
assert("P keys are official", pAudit.unknown.length===0, JSON.stringify(pAudit.unknown));

function missingIds(rows){ return (rows||[]).map(r=>r.id); }
function hasId(rows, id){ return missingIds(rows).includes(id); }

// 1↔2: only Dead branch (no P) is listed; Cavity on trunk is not
{
  const A=parseTrees("TG-T0001\nTG-T0002\nTG-T0003\n", false);
  const P=parsePhotos("TG-T0001_Dead branch.jpg\nTG-T0002_Cavity on trunk.jpg\nTG-T0003_Tag.jpg\nTG-T0003_Whole view.jpg\nTG-T0003_Trunk base.jpg\nTG-T0003_Crown.jpg\n", false, true);
  const rows=listTreesMissingP(A.uniq, P, [], {defectMode:false});
  assert("1↔2 Dead branch listed as no P", hasId(rows,"TG-T0001"), JSON.stringify(rows));
  assert("1↔2 Cavity on trunk not listed", !hasId(rows,"TG-T0002"), JSON.stringify(rows));
  assert("1↔2 standard-only tree listed as no P", hasId(rows,"TG-T0003"), JSON.stringify(rows));
  const r1=rows.find(r=>r.id==="TG-T0001");
  assert("1↔2 Dead branch line shows description", r1 && (r1.photos||[]).join(" ")==="Dead branch", JSON.stringify(r1));
  const r3=rows.find(r=>r.id==="TG-T0003");
  assert("1↔2 standard-only has no defect descs", r3 && (r3.photos||[]).length===0, JSON.stringify(r3));
  assert("1↔2 treeHasOfficialP Dead branch false", treeHasOfficialP("TG-T0001", P, [], {defectMode:false})===false);
  assert("1↔2 treeHasOfficialP Cavity true", treeHasOfficialP("TG-T0002", P, [], {defectMode:false})===true);
}

// Underscore filename form counts as official P
{
  const P=parsePhotos("TG-T0100_Cavity_on_trunk.jpg\n", false, true);
  const rows=listTreesMissingP(["TG-T0100"], P, [], {defectMode:false});
  assert("underscore Cavity_on_trunk counts as P (not listed)", rows.length===0, JSON.stringify(rows));
  assert("underscore treeHasOfficialP", treeHasOfficialP("TG-T0100", P, [], {defectMode:false})===true);
}

// Crossing trunk (no P) listed; Crossing trunks (Structure P) not listed
{
  const P=parsePhotos("TG-T0201_Crossing trunk.jpg\nTG-T0202_Crossing trunks.jpg\n", false, true);
  const rows=listTreesMissingP(["TG-T0201","TG-T0202"], P, [], {defectMode:false});
  assert("Crossing trunk alone listed", hasId(rows,"TG-T0201") && !hasId(rows,"TG-T0202"), JSON.stringify(rows));
}

// 2↔3: P only in Excel C (photo is non-P) is not listed; photos-only Dead branch would be listed in 1↔2
{
  const P=parsePhotos("TG-T0301_Dead branch.jpg\n", false, true);
  const excel=parseExcelLines("TG-T0301\tCavity on trunk\n", false);
  const rows23=listTreesMissingP(["TG-T0301"], P, excel, {defectMode:true});
  const rows12=listTreesMissingP(["TG-T0301"], P, excel, {defectMode:false});
  assert("2↔3 P only in Excel C is not listed", rows23.length===0, JSON.stringify(rows23));
  assert("1↔2 same tree still listed (C ignored)", rows12.length===1 && rows12[0].id==="TG-T0301", JSON.stringify(rows12));
}

// 2↔3: typo / near wording in C does not count as P data
{
  const P=parsePhotos("TG-T0401_Dead branch.jpg\n", false, true);
  const excel=parseExcelLines("TG-T0401\tCavity on trunck\n", false);
  const rows=listTreesMissingP(["TG-T0401"], P, excel, {defectMode:true});
  assert("2↔3 typo Cavity on trunck does not count as P", rows.length===1 && rows[0].id==="TG-T0401", JSON.stringify(rows));
}


if (failed) {
  console.log("\n" + failed + " failed");
  process.exit(1);
}
console.log("\nAll typo regressions passed");
