import fs from "node:fs";
import path from "node:path";

const snapshot = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "live-snapshot.json"), "utf8"));
const regionsData = snapshot.regions;
const activeRegions = regionsData.regions.filter((r) => (r.leaves || []).length > 0);
console.log("Total regions:", regionsData.regions.length, "Active measured regions:", activeRegions.length);
console.log("Active region sample (first 25):");
console.log(
  activeRegions
    .slice(0, 25)
    .map((r) => `${r.slug}:${r.name_ko}(${r.level},leaves=${r.leaves.length})`)
    .join(" | ")
);
console.log("Rest:");
console.log(
  activeRegions
    .slice(25)
    .map((r) => `${r.slug}:${r.name_ko}(${r.level})`)
    .join(" | ")
);

const mReg = snapshot.modelsRegional;
console.log("\nRegional models:", mReg.models.map((m) => `${m.model_id}(${m.name},w=${m.weight})`).join(", "));

const srcs = snapshot.sources;
console.log("\nSources week:", srcs.week_start, "types:", srcs.types.map((t) => t.type).join(", "));
console.log("Top 10 domains:", srcs.domains.slice(0, 10).map((d) => `${d.domain}(${d.type}:${d.responses})`).join(", "));
