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
  treeHasOfficialP,
  descriptionHasOfficialP,
  defectDescWithPMark,
  applyTreeViewFilter,
  treeIsIncompletePhotos,
  descriptionHasPData,
  isUnofficialCaption,
  isUnofficialPAlias,
  isExactOfficialCaption,
  renderDefectCaptionHtml,
  officialCanonical,
  defectsExactEqual,
  defectMatch,
  flattenDefectParts,
  buildDefectCompare,
  pairDefectParts,
  collectOfficialNear,
  hideFormatOnlyDefectExceptions,
  isFormatOnlyOfficialNear,
  mismatchDisplayExcel,
  mismatchDisplaySuffixes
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
  const typoHits=[], nearHits=[], unofficialHits=[], notExact=[];
  OFFICIAL_DEFECTS.forEach(d=>{
    if(!isOfficialExact(d)) notExact.push(d);
    const h=findTyposInText(d);
    if(h.length) typoHits.push({d,h});
    const s=suggestOfficialDesc(d);
    if(s) nearHits.push({d,s});
    if(isUnofficialCaption(d)) unofficialHits.push(d);
  });
  return {n:OFFICIAL_DEFECTS.length, typoHits, nearHits, unofficialHits, notExact};
})()`, context);
assert("official list count 196", officialAudit.n===196, String(officialAudit.n));
assert("all official names are exact-official", officialAudit.notExact.length===0, JSON.stringify(officialAudit.notExact));
assert("no official description in typo list", officialAudit.typoHits.length===0, JSON.stringify(officialAudit.typoHits));
assert("no official description in 類似表內", officialAudit.nearHits.length===0, JSON.stringify(officialAudit.nearHits));
assert("no official description is green unofficial", officialAudit.unofficialHits.length===0, JSON.stringify(officialAudit.unofficialHits));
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
assert("official list still 196 with P map", pAudit.n===196, String(pAudit.n));
assert("P counts Health 28 Structure 79 Form 38 any 111", pAudit.h===28 && pAudit.s===79 && pAudit.f===38 && pAudit.any===111, JSON.stringify(pAudit));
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



// Combined comma-separated suffix: any official P part counts (T1544)
const COMBINED = "Imbalanced crown, Dead twigs, Drooping branches, Topped";
assert("combined suffix is not a single official exact item", !isOfficialExact(COMBINED));
assert("isOfficialPItem combined whole string false", !isOfficialPItem(COMBINED));
assert("descriptionHasOfficialP combined suffix true", descriptionHasOfficialP(COMBINED)===true);
assert("descriptionHasOfficialP Imbalanced crown true", descriptionHasOfficialP("Imbalanced crown")===true);
assert("descriptionHasOfficialP Dead twigs false", descriptionHasOfficialP("Dead twigs")===false);
assert("descriptionHasOfficialP Chinese comma combined true", descriptionHasOfficialP("Imbalanced crown，Dead twigs")===true);
{
  const P=parsePhotos("TG-T1544_"+COMBINED+".jpg\nTG-T1544_On slope.jpg\n", false, true);
  const rows=listTreesMissingP(["TG-T1544"], P, [], {defectMode:false});
  assert("T1544 combined suffix has P (not listed)", rows.length===0, JSON.stringify(rows));
  assert("T1544 treeHasOfficialP true", treeHasOfficialP("TG-T1544", P, [], {defectMode:false})===true);
  const mark=defectDescWithPMark(COMBINED);
  assert("T1544 P mark keeps combined text", ["Imbalanced crown","Dead twigs","Drooping branches","Topped"].every(p=>mark.indexOf(p)>=0) && !/caption-unofficial/.test(mark), mark);
  assert("T1544 P mark has P badge", /class="p-mark"/.test(mark), mark);
  assert("T1544 official parts are not green", !/caption-unofficial/.test(mark), mark);
}
// Both Crown conflict / Crown in conflict with building are official Form P
assert("Crown in conflict with building official exact", isOfficialExact("Crown in conflict with building"));
assert("Crown conflict with building official exact", isOfficialExact("Crown conflict with building"));
assert("Crown in conflict with building official P", isOfficialPItem("Crown in conflict with building")===true);
assert("Crown conflict with building official P", isOfficialPItem("Crown conflict with building")===true);
assert("suggest Crown in conflict with building null", suggestOfficialDesc("Crown in conflict with building")==null);
assert("suggest Crown conflict with building null", suggestOfficialDesc("Crown conflict with building")==null);
{
  const P=parsePhotos("TG-T1480_Crown in conflict with building.jpg\n", false, true);
  const rows=listTreesMissingP(["TG-T1480"], P, [], {defectMode:false});
  assert("T1480 Crown in conflict has P (not listed)", rows.length===0, JSON.stringify(rows));
  assert("T1480 treeHasOfficialP true", treeHasOfficialP("TG-T1480", P, [], {defectMode:false})===true);
  const html=defectDescWithPMark("Crown in conflict with building");
  assert("T1480 official P mark, not green", /class="p-mark"/.test(html) && !/caption-unofficial/.test(html), html);
}
// Official name with no P flag
assert("Trunk in conflict with hoarding official exact", isOfficialExact("Trunk in conflict with hoarding"));
assert("Trunk in conflict with hoarding is not P", isOfficialPItem("Trunk in conflict with hoarding")===false);
assert("descriptionHasOfficialP Trunk in conflict with hoarding false", descriptionHasOfficialP("Trunk in conflict with hoarding")===false);
{
  const P=parsePhotos("TG-T1482_Trunk in conflict with hoarding.jpg\n", false, true);
  const rows=listTreesMissingP(["TG-T1482"], P, [], {defectMode:false});
  assert("T1482 official non-P listed", hasId(rows,"TG-T1482"), JSON.stringify(rows));
  assert("T1482 treeHasOfficialP false", treeHasOfficialP("TG-T1482", P, [], {defectMode:false})===false);
  assert("T1482 no P mark", !/class="p-mark"/.test(defectDescWithPMark("Trunk in conflict with hoarding")));
}

// View filters: no-P and incomplete (union when both)
{
  const four = (id, types) => types.map(t=>id+"_"+t+".jpg").join("\n");
  const photos = [
    four("TG-T0001", ["Tag","Whole view","Trunk base","Crown"])+"\nTG-T0001_Dead branch.jpg",
    "TG-T0002_Cavity on trunk.jpg",
    "TG-T0003_Dead branch.jpg",
    four("TG-T0004", ["Tag","Whole view","Trunk base","Crown"])+"\nTG-T0004_Cavity on trunk.jpg"
  ].join("\n");
  const P=parsePhotos(photos+"\n", false, true);
  const ids=["TG-T0001","TG-T0002","TG-T0003","TG-T0004"];
  const missingP=listTreesMissingP(ids, P, [], {defectMode:false});
  assert("filter fixture no-P are T0001 and T0003", missingIds(missingP).slice().sort().join(",")==="TG-T0001,TG-T0003", JSON.stringify(missingP));
  assert("T0001 complete photos", treeIsIncompletePhotos("TG-T0001", P)===false);
  assert("T0002 incomplete photos", treeIsIncompletePhotos("TG-T0002", P)===true);
  assert("T0003 incomplete photos", treeIsIncompletePhotos("TG-T0003", P)===true);
  assert("T0004 complete photos", treeIsIncompletePhotos("TG-T0004", P)===false);
  const onlyNoP=applyTreeViewFilter(ids, P, [], {defectMode:false, missingP, flags:{noP:true, incomplete:false}});
  const onlyMiss=applyTreeViewFilter(ids, P, [], {defectMode:false, missingP, flags:{noP:false, incomplete:true}});
  const both=applyTreeViewFilter(ids, P, [], {defectMode:false, missingP, flags:{noP:true, incomplete:true}});
  const none=applyTreeViewFilter(ids, P, [], {defectMode:false, missingP, flags:{noP:false, incomplete:false}});
  assert("filter no-P only", onlyNoP.join(",")==="TG-T0001,TG-T0003", String(onlyNoP));
  assert("filter incomplete only", onlyMiss.join(",")==="TG-T0002,TG-T0003", String(onlyMiss));
  assert("filter union", both.join(",")==="TG-T0001,TG-T0002,TG-T0003", String(both));
  assert("filter default all", none.join(",")==="TG-T0001,TG-T0002,TG-T0003,TG-T0004", String(none));
}



// Unofficial captions are not official and display green; official names are not green
assert("unofficial caption not official exact", !isOfficialExact("Mystery canker on leaf tip"));
assert("unofficial caption isUnofficialCaption", isUnofficialCaption("Mystery canker on leaf tip")===true);
assert("official Cavity on trunk is not unofficial", isUnofficialCaption("Cavity on trunk")===false);
assert("official exact caption Cavity on trunk", isExactOfficialCaption("Cavity on trunk")===true);
assert("filename form Cavity_on_trunk is official not green", isExactOfficialCaption("Cavity_on_trunk")===true && isUnofficialCaption("Cavity_on_trunk")===false);
{
  const html=renderDefectCaptionHtml("Mystery canker on leaf tip");
  assert("unofficial caption html is green", /caption-unofficial/.test(html) && html.indexOf("Mystery canker on leaf tip")>=0, html);
  assert("unofficial non-alias has no P mark", !/class="p-mark"/.test(html), html);
}
{
  const html=renderDefectCaptionHtml("Cavity on trunk");
  assert("official caption html is not green", !/caption-unofficial/.test(html) && html.indexOf("Cavity on trunk")>=0, html);
  assert("official Cavity on trunk has P mark", /class="p-mark"/.test(html), html);
}

// Six new official names (former aliases + three more) are exact official, not green, with P flags
const NEW_OFFICIAL_P = [
  ["Dead leader", {health:true, structure:true, form:true}],
  ["Wound on trunk with decay", {health:false, structure:true, form:false}],
  ["Co-dominant trunks with narrow angle", {health:false, structure:true, form:false}],
  ["Crown in conflict with building", {health:false, structure:false, form:true}],
  ["Crown covered by climber", {health:true, structure:false, form:false}],
  ["Trunk crossing", {health:false, structure:false, form:true}]
];
NEW_OFFICIAL_P.forEach(([name, flags])=>{
  assert(name+" official exact", isOfficialExact(name));
  assert(name+" exact official caption", isExactOfficialCaption(name)===true);
  assert(name+" not unofficial / not green", isUnofficialCaption(name)===false);
  assert(name+" not unofficial alias", isUnofficialPAlias(name)===false);
  assert(name+" isOfficialPItem true", isOfficialPItem(name)===true);
  assert(name+" descriptionHasOfficialP true", descriptionHasOfficialP(name)===true);
  assert(name+" suggestOfficialDesc null", suggestOfficialDesc(name)==null);
  assert(name+" not typo", findTyposInText(name).length===0, JSON.stringify(findTyposInText(name)));
  const f=officialPFlags(name);
  assert(name+" flags", f.health===flags.health && f.structure===flags.structure && f.form===flags.form, JSON.stringify(f));
  const html=renderDefectCaptionHtml(name);
  assert(name+" html not green", !/caption-unofficial/.test(html) && html.indexOf(name)>=0, html);
  assert(name+" html official P mark", /class="p-mark"/.test(html) && !/p-mark-alias/.test(html), html);
  const P=parsePhotos("TG-T9001_"+name+".jpg\n", false, true);
  const rows=listTreesMissingP(["TG-T9001"], P, [], {defectMode:false});
  assert(name+" tree not in no-P list", rows.length===0, JSON.stringify(rows));
  assert(name+" treeHasOfficialP true", treeHasOfficialP("TG-T9001", P, [], {defectMode:false})===true);
});
// Case / underscore / hyphen-space still resolve to the new official names (not unofficial-green)
assert("Dead_leader official not green", isOfficialExact("Dead_leader")===false && isExactOfficialCaption("Dead_leader")===true && isUnofficialCaption("Dead_leader")===false && isOfficialPItem("Dead_leader")===true);
assert("DEAD LEADER official P", isOfficialPItem("DEAD LEADER")===true && isUnofficialCaption("DEAD LEADER")===false);
assert("wound on trunk with decay official (case)", isOfficialExact("wound on trunk with decay") && isUnofficialCaption("wound on trunk with decay")===false && isOfficialPItem("wound on trunk with decay")===true);
assert("Co dominant trunks with narrow angle official P", isExactOfficialCaption("Co dominant trunks with narrow angle")===true && isOfficialPItem("Co dominant trunks with narrow angle")===true && isUnofficialCaption("Co dominant trunks with narrow angle")===false);
assert("wound_on_trunk_with_decay official P", isExactOfficialCaption("wound_on_trunk_with_decay")===true && isOfficialPItem("wound_on_trunk_with_decay")===true);
// Both deadwood word-order forms stay official Structure P
assert("Wound with decay on trunk official exact", isOfficialExact("Wound with decay on trunk"));
assert("Wound with decay on trunk not unofficial", isUnofficialCaption("Wound with decay on trunk")===false);
assert("Wound with decay on trunk official P", isOfficialPItem("Wound with decay on trunk")===true);
assert("Wound on trunk with decay official exact", isOfficialExact("Wound on trunk with decay"));
{
  const html=renderDefectCaptionHtml("Wound with decay on trunk");
  assert("Wound with decay on trunk not green", !/caption-unofficial/.test(html), html);
}
// Multiple trunks is a single official name with Form P; Exposed roots is Structure P
assert("Multiple trunks official exact once", isOfficialExact("Multiple trunks"));
assert("Multiple trunks Form P", officialPFlags("Multiple trunks").form===true && officialPFlags("Multiple trunks").health===false && officialPFlags("Multiple trunks").structure===false);
assert("Exposed roots official exact", isOfficialExact("Exposed roots"));
assert("Exposed roots Structure P", isOfficialPItem("Exposed roots")===true && officialPFlags("Exposed roots").structure===true && officialPFlags("Exposed roots").health===false && officialPFlags("Exposed roots").form===false);
{
  const n=vm.runInContext(`OFFICIAL_DEFECTS.filter(d=>d==="Multiple trunks").length`, context);
  assert("Multiple trunks listed once", n===1, String(n));
}
// Combined official + official: wording visible, neither green, has P
{
  const comb="Dead branch, Dead leader";
  const html=renderDefectCaptionHtml(comb);
  assert("mixed combined keeps wording", html.indexOf("Dead branch")>=0 && html.indexOf("Dead leader")>=0, html);
  assert("mixed combined both official not green", !/caption-unofficial/.test(html), html);
  const P=parsePhotos("TG-T9002_"+comb+".jpg\n", false, true);
  assert("mixed combined tree has P", treeHasOfficialP("TG-T9002", P, [], {defectMode:false})===true);
  assert("mixed combined not in no-P list", listTreesMissingP(["TG-T9002"], P, [], {defectMode:false}).length===0);
}
// Combined official + unofficial still greens only the unofficial part
{
  const comb="Dead branch, Mystery canker on leaf tip";
  const html=renderDefectCaptionHtml(comb);
  assert("official+unofficial keeps wording", html.indexOf("Dead branch")>=0 && html.indexOf("Mystery canker on leaf tip")>=0, html);
  assert("official+unofficial greens only unofficial", /caption-unofficial/.test(html) && /caption-unofficial">Mystery canker on leaf tip</.test(html) && !/caption-unofficial">Dead branch</.test(html), html);
}
// Near/typo wording is green and does not count as official P
assert("Dead leder typo is unofficial not alias P", isUnofficialCaption("Dead leder")===true && isUnofficialPAlias("Dead leder")===false && descriptionHasPData("Dead leder")===false && !isOfficialExact("Dead leder"));



// 2↔3: format-only differences match; real wording differences do not
assert("defectMatch case", defectMatch("Trunk Base", "trunk base")===true);
assert("defectMatch underscore vs space", defectMatch("Cavity_on_trunk", "Cavity on trunk")===true);
assert("defectMatch hyphen vs space", defectMatch("Cavity-on-trunk", "Cavity on trunk")===true);
assert("defectMatch Co-dominant hyphen", defectMatch("Co-dominant branches", "Co dominant branches")===true);
assert("defectsExactEqual underscore filename form", defectsExactEqual("Cavity on trunk", ["Cavity_on_trunk"])===true);
assert("defectsExactEqual trailing (1)", defectsExactEqual("Cavity on trunk", ["Cavity on trunk (1)"])===true);
assert("defectsExactEqual trailing (2) glued", defectsExactEqual("Cavity on trunk", ["Cavity on trunk(2)"])===true);
assert("defectsExactEqual wrapping brackets", defectsExactEqual("(Cavity on trunk)", ["Cavity on trunk"])===true);
assert("defectsExactEqual C combined vs two suffixes", defectsExactEqual("Imbalanced crown, Dead twigs", ["Imbalanced crown", "Dead twigs"])===true);
assert("defectsExactEqual one combined suffix vs C parts", defectsExactEqual("Imbalanced crown, Dead twigs", ["Imbalanced crown, Dead twigs"])===true);
assert("defectsExactEqual semicolon and order", defectsExactEqual("Dead twigs; Imbalanced crown", ["Imbalanced crown", "Dead twigs"])===true);
assert("defectsExactEqual Chinese comma and order", defectsExactEqual("Imbalanced crown，Dead twigs", ["Dead twigs", "Imbalanced crown"])===true);
assert("flatten combined suffix has two parts", flattenDefectParts(["Imbalanced crown, Dead twigs"]).length===2);
assert("Leanings ≠ Leaning", defectMatch("Leanings", "Leaning")===false);
assert("Crown in conflict ≠ Crown conflict", defectMatch("Crown in conflict with building", "Crown conflict with building")===false);
assert("tree base ≠ Trunk base", defectMatch("tree base", "Trunk base")===false);
assert("defectsExactEqual Leanings not Leaning", defectsExactEqual("Leaning", ["Leanings"])===false);
assert("defectsExactEqual leftover part not equal", defectsExactEqual("Imbalanced crown, Dead twigs", ["Imbalanced crown"])===false);
assert("defectsExactEqual extra photo not equal", defectsExactEqual("Cavity on trunk", ["Cavity on trunk", "Dead branch"])===false);
{
  const A=parseTrees("TG-T1001\nTG-T1002\nTG-T1003\n", false);
  const P=parsePhotos(
    "TG-T1001_Cavity_on_trunk(1).jpg\nTG-T1001_Tag.jpg\n"+
    "TG-T1002_Imbalanced crown.jpg\nTG-T1002_Dead twigs.jpg\n"+
    "TG-T1003_Crown in conflict with building.jpg\n",
    false, true
  );
  const excel=parseExcelLines(
    "TG-T1001\tCavity on trunk\n"+
    "TG-T1002\tDead twigs, Imbalanced crown\n"+
    "TG-T1003\tCrown conflict with building\n",
    false
  );
  const D=buildDefectCompare(A, P, excel, A.uniq, true);
  const hidden=hideFormatOnlyDefectExceptions(D, collectAllTypos(A, P, excel, false), collectOfficialNear(P, excel));
  const matched=new Set((D.matched||[]).map(o=>o.id));
  const mismatch=new Set((D.mismatch||[]).map(o=>o.id));
  const nearIds=new Set((hidden.officialNear||[]).map(r=>r.id));
  const typoIds=new Set((hidden.typos||[]).map(r=>r.id));
  assert("2↔3 format-only Cavity_on_trunk(1) 對上", matched.has("TG-T1001") && !mismatch.has("TG-T1001"), JSON.stringify(D.matched)+" | "+JSON.stringify(D.mismatch));
  assert("2↔3 split/order 對上", matched.has("TG-T1002") && !mismatch.has("TG-T1002"), JSON.stringify(D.matched));
  assert("2↔3 wording difference 唔啱", mismatch.has("TG-T1003") && !matched.has("TG-T1003"), JSON.stringify(D.mismatch));
  assert("2↔3 format-only not in official-near", !nearIds.has("TG-T1001") && !nearIds.has("TG-T1002"), JSON.stringify(hidden.officialNear));
  assert("2↔3 format-only not in typo list", !typoIds.has("TG-T1001") && !typoIds.has("TG-T1002"), JSON.stringify(hidden.typos));
  const rawNear=collectOfficialNear(P, excel);
  assert("raw official-near still sees underscore form", rawNear.some(r=>r.id==="TG-T1001" && /Cavity_on_trunk/.test(r.actual||"") && isFormatOnlyOfficialNear(r)), JSON.stringify(rawNear));
}
{
  const A=parseTrees("TG-T2001\nTG-T2002\nTG-T2003\nTG-T2004\n", false);
  const P=parsePhotos(
    "TG-T2001_Co-dominant branches.jpg\n"+
    "TG-T2002_Leanings.jpg\n"+
    "TG-T2003_tree base.jpg\n"+
    "TG-T2004_Cavity_on_trunk.jpg\nTG-T2004_Leanings.jpg\n",
    false, true
  );
  const excel=parseExcelLines(
    "TG-T2001\tCo dominant branches\n"+
    "TG-T2002\tLeaning\n"+
    "TG-T2003\tTrunk base\n"+
    "TG-T2004\tCavity on trunk, Leaning\n",
    false
  );
  const D=buildDefectCompare(A, P, excel, A.uniq, true);
  const hidden=hideFormatOnlyDefectExceptions(D, collectAllTypos(A, P, excel, false), collectOfficialNear(P, excel));
  const matched=new Set((D.matched||[]).map(o=>o.id));
  const mismatchBy=Object.fromEntries((D.mismatch||[]).map(o=>[o.id,o]));
  const near=hidden.officialNear||[];
  const typo=hidden.typos||[];
  assert("hyphen/space Co-dominant 對上 not 唔啱", matched.has("TG-T2001") && !mismatchBy["TG-T2001"], JSON.stringify(D.matched));
  assert("hyphen/space Co-dominant not in official-near/typo", !near.some(r=>r.id==="TG-T2001") && !typo.some(r=>r.id==="TG-T2001"), JSON.stringify({near, typo}));
  assert("Leanings ≠ Leaning still 唔啱", !!mismatchBy["TG-T2002"] && !matched.has("TG-T2002"), JSON.stringify(D.mismatch));
  assert("Leanings official-near still listed", near.some(r=>r.id==="TG-T2002" && /Leanings/i.test(r.actual||"") && /Leaning/i.test(r.suggestion||"")), JSON.stringify(near));
  assert("tree base ≠ Trunk base still 唔啱", !!mismatchBy["TG-T2003"] && !matched.has("TG-T2003"), JSON.stringify(D.mismatch));
  assert("tree base typo or official-near still listed", typo.some(r=>r.id==="TG-T2003") || near.some(r=>r.id==="TG-T2003"), JSON.stringify({typo, near}));
  assert("mixed tree still 唔啱 for wording leftover", !!mismatchBy["TG-T2004"] && !matched.has("TG-T2004"));
  const mixed=mismatchBy["TG-T2004"];
  const excelShown=mismatchDisplayExcel(mixed);
  const sufShown=mismatchDisplaySuffixes(mixed);
  assert("mixed 唔啱 hides format-only Cavity pair", !/cavity/i.test(excelShown) && !sufShown.some(s=>/cavity/i.test(s)), excelShown+" | "+JSON.stringify(sufShown));
  assert("mixed 唔啱 shows Leanings vs Leaning", /leaning/i.test(excelShown) && sufShown.some(s=>/leanings/i.test(s)), excelShown+" | "+JSON.stringify(sufShown));
  assert("mixed official-near omits format-only Cavity", !near.some(r=>r.id==="TG-T2004" && /cavity/i.test(r.actual||"")), JSON.stringify(near.filter(r=>r.id==="TG-T2004")));
  assert("mixed official-near keeps Leanings", near.some(r=>r.id==="TG-T2004" && /Leanings/i.test(r.actual||"")), JSON.stringify(near.filter(r=>r.id==="TG-T2004")));
}


// Independent standard-four check
{
  const std=vm.runInContext("({buildStandardCheck,sortStandardRows,toggleStandardSort,standardExportRows,runStandard,renderStandard})",context);
  const all=id=>["Tag","Whole view","Trunk base","Crown"].map(n=>`${id}_${n}.jpg`).join("\n");
  const photos=[
    "T2_tag.JPG\nT2_WHOLE VIEW.jpg\nT2_trunk BASE.JpG\nT2_Crown.HEIC",
    "T3_Tag.jpg\nT3_Whole view.jpg\nT3_Trunk base.jpg\nT3_Cavity on trunk.jpg",
    "T10_Tag.jpg\nT10_Whole view.jpg\nT10_Trunk.jpg\nT10_Crown.jpg",
    "T4_Dead branch.jpg",
    ...["T2","T3","T10"].flatMap(id=>[id+"_Dead twigs.jpg",id+"_Leaning.jpg"]),
    all("T20"),
    "T20_Dead twigs.jpg","T20_Leaning.jpg"
  ].join("\n");
  const A=parseTrees("T20\nT10\nT11\nT4\nT3\nT2\nT2\n",false);
  const P=parsePhotos(photos,false,true);
  const S=std.buildStandardCheck(A,P,true);
  const by=Object.fromEntries(S.rows.map(r=>[r.id,r]));
  const ids=rows=>rows.map(r=>r.id).join(",");
  assert("standard: numeric tree order and unique trees",ids(S.rows)==="T2,T3,T4,T10,T11,T20",ids(S.rows));
  assert("standard: four angles and two defect photos is complete",by.T2.complete && by.T2.status==="齊",JSON.stringify(by.T2));
  assert("existing 1↔2 still requires defect photo",treeIsIncompletePhotos("T2",parsePhotos(all("T2"),false,true))===true);
  assert("standard: only Crown missing is incomplete",!by.T3.complete && by.T3.status==="欠 Crown",JSON.stringify(by.T3));
  assert("standard: bare Trunk is not Trunk base",!by.T10.present["Trunk base"] && by.T10.status==="欠 Trunk base",JSON.stringify(by.T10));
  assert("standard: no photos misses all six items",by.T11.missing.join(",")==="Tag,Whole view,Trunk base,Crown,Defect 1,Defect 2");
  assert("standard: totals and per-angle counts",S.total===6 && S.complete===2 && S.incomplete===4 &&
    S.missingByAngle.Tag===2 && S.missingByAngle["Whole view"]===2 && S.missingByAngle["Trunk base"]===3 && S.missingByAngle.Crown===3,
    JSON.stringify(S.missingByAngle));
  const emptyA=parseTrees("  \n",false);
  const P2=parsePhotos(photos+"\nT30_Dead branch.jpg",false,true);
  const fallback=std.buildStandardCheck(emptyA,P2,true);
  assert("standard: empty A uses photo trees, including defect-only trees",ids(fallback.rows)==="T2,T3,T4,T10,T20,T30",ids(fallback.rows));
  const limited=parseTrees("T2",false);
  assert("standard: A limits scope like 1↔2",ids(std.buildStandardCheck(limited,P,true).rows)==="T2");
  assert("standard: unchecked A-only includes photo trees",std.buildStandardCheck(limited,P,false).total===5);

  assert("standard sort default id",ids(std.sortStandardRows(S.rows))=== "T2,T3,T4,T10,T11,T20");
  assert("standard sort id descending",ids(std.sortStandardRows(S.rows,{key:"id",reverse:true}))==="T20,T11,T10,T4,T3,T2");
  assert("standard sort incomplete first",ids(std.sortStandardRows(S.rows,{key:"status",reverse:false}))==="T3,T4,T10,T11,T2,T20");
  assert("standard sort complete first",ids(std.sortStandardRows(S.rows,{key:"status",reverse:true}))==="T2,T20,T3,T4,T10,T11");
  assert("standard sort Crown missing first",ids(std.sortStandardRows(S.rows,{key:"Crown",reverse:false}))==="T3,T4,T11,T2,T10,T20");
  assert("standard sort Crown present first",ids(std.sortStandardRows(S.rows,{key:"Crown",reverse:true}))==="T2,T10,T20,T3,T4,T11");
  ["Tag","Whole view","Trunk base","Crown","Defect 1","Defect 2"].forEach(n=>{
    let s=std.toggleStandardSort({key:"id",reverse:false},n);
    const first=std.sortStandardRows(S.rows,s);
    const missingN=S.rows.filter(r=>!r.present[n]).length;
    assert("standard sort "+n+" missing first",first.slice(0,missingN).every(r=>!r.present[n]) && first.slice(missingN).every(r=>r.present[n]));
    s=std.toggleStandardSort(s,n);
    const second=std.sortStandardRows(S.rows,s);
    assert("standard sort "+n+" second click present first",second.slice(0,S.rows.length-missingN).every(r=>r.present[n]) && second.slice(S.rows.length-missingN).every(r=>!r.present[n]));
  });
  const exp=std.standardExportRows(S,{key:"Trunk base",reverse:false});
  assert("standard export columns",JSON.stringify(exp[0])===JSON.stringify(["樹號","Tag","Whole view","Trunk base","Crown","Defect 1","Defect 2","狀態"]));
  assert("standard export follows sort",exp.slice(1).map(r=>r[0]).join(",")==="T4,T10,T11,T2,T3,T20" &&
    exp.find(r=>r[0]==="T2").slice(1).join(",")==="✓,✓,✓,✓,Dead twigs,Leaning,齊",JSON.stringify(exp));

  // Dedicated defect-photo coverage
  {
    const Q=parsePhotos([
      all("T41"),
      "T42_Z unknown defect.jpg",all("T42"),"T42_Cavity on trunk, Dead twigs.jpg","T42_Dead branch.jpg",
      all("T43"),"T43_Dead branch.jpg"
    ].join(String.fromCharCode(10)),false,true);
    const D=std.buildStandardCheck(parseTrees(["T41","T42","T43"].join(String.fromCharCode(10)),false),Q,true);
    const [a,b,c]=D.rows;
    assert("standard: no defect photos flags Defect 1 and Defect 2",!a.complete && a.status==="欠 Defect 1、Defect 2",JSON.stringify(a));
    assert("standard: one defect photo flags missing Defect 2",!c.complete && c.status==="欠 Defect 2",JSON.stringify(c));
    assert("standard: first two defect photos in matrix order",b.complete && D.complete===1 &&
      b.defects["Defect 1"]==="Z unknown defect" && b.defects["Defect 2"]==="Cavity on trunk, Dead twigs",JSON.stringify(b));
    assert("standard: defect missing counts",D.missingByAngle["Defect 1"]===1 && D.missingByAngle["Defect 2"]===2);
    ["Defect 1","Defect 2"].forEach(n=>{
      const expected=n==="Defect 1"?"T41,T42,T43":"T41,T43,T42";
      const reversed=n==="Defect 1"?"T42,T43,T41":"T42,T41,T43";
      assert("standard sort "+n+" missing first exact",ids(std.sortStandardRows(D.rows,{key:n,reverse:false}))===expected);
      assert("standard sort "+n+" present first exact",ids(std.sortStandardRows(D.rows,{key:n,reverse:true}))===reversed);
    });
    const E=std.standardExportRows(D,{key:"Defect 2",reverse:true});
    assert("standard export defects in sorted order",E.slice(1).map(r=>r[0]).join(",")==="T42,T41,T43" &&
      E[1][5]==="Z unknown defect" && E[1][6]==="Cavity on trunk, Dead twigs" &&
      E[2][5]==="—" && E[2][6]==="—" && E[3][6]==="—",JSON.stringify(E));
    assert("existing 1↔2 still allows one defect photo",treeIsIncompletePhotos("T43",Q)===false);
  }

  // Run through UI handlers with a minimal DOM; ignore hidden C and old P filters.
  const originalDoc=context.document;
  const elements={};
  const element=id=>{
    if(!elements[id]){
      const classes=new Set();
      elements[id]={id,value:"",checked:false,innerHTML:"",style:{},textContent:"",dataset:{},querySelector:()=>null,
        querySelectorAll:()=>[],classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),toggle(){},contains:c=>classes.has(c)}};
    }
    return elements[id];
  };
  element("modeStd").checked=true;
  element("onlyFromA").checked=true;
  element("filterJunk").checked=true;
  element("filterNoP").checked=true;
  element("filterIncomplete").checked=true;
  element("listA").value="T2\nT3\nT10";
  element("listB").value=photos;
  Object.defineProperty(element("listC"),"value",{get(){throw new Error("C must not be read");}});
  let exported=null;
  try{
    context.Blob=Blob;
    context.document={...originalDoc,getElementById:element,querySelector:()=>null,querySelectorAll:()=>[]};
    vm.runInContext("syncModeUI();run();",context);
    assert("standard UI hides C",element("cardC").style.display==="none" && element("viewFilters").classList.contains("on")===false);
    const table=element("p-standard").innerHTML;
    assert("standard UI shows only standard columns",table.includes("標準四張 + Defect 1／2 齊唔齊") && table.includes('data-std-sort="Defect 1"') && table.includes('data-std-sort="Defect 2"') && !table.includes("row-nop") &&
      (table.match(/<th /g)||[]).length===8,table);
    assert("standard UI green and orange cells",table.includes('class="cell-ok"') && table.includes('class="cell-no"'));
    context.clickStandardSort("Crown");
    assert("standard UI header click selects missing first",element("p-standard").innerHTML.includes('value="Crown|0" selected'));
    context.clickStandardSort("Crown");
    assert("standard UI second click reverses",element("p-standard").innerHTML.includes('value="Crown|1" selected'));
    context.setStandardSort("status|0");
    vm.runInContext(`(function(){globalThis.__oldBuild=buildXlsxBytes;globalThis.__oldDownload=downloadBlob;})()`,context);
    context.__captureExport=sheets=>{exported=sheets;};
    vm.runInContext("buildXlsxBytes=function(s){__captureExport(s);return [];};downloadBlob=function(){};exportExcel();",context);
    assert("standard UI export matches current sort",exported && exported.length===1 &&
      exported[0].rows.slice(1).map(r=>r[0]).join(",")==="T3,T10,T2",JSON.stringify(exported));
    element("modeStd").checked=false;
    element("mode12").checked=true;
    vm.runInContext("syncModeUI();",context);
    assert("switching back restores C input",element("cardC").style.display==="");
  }finally{
    vm.runInContext("if(globalThis.__oldBuild){buildXlsxBytes=__oldBuild;downloadBlob=__oldDownload;}last=null;",context);
    context.document=originalDoc;
  }
}

if (failed) {
  console.log("\n" + failed + " failed");
  process.exit(1);
}
console.log("\nAll typo regressions passed");
