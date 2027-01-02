// Writes the reading check question bank as CSV (id, plan_id, day_number, prompt, options, correct_index, reference).
// Run: bun scripts/build-reading-check-bank.mjs > /tmp/reading-check-bank.csv
import { readFileSync } from "node:fs";
import { buildReadingCheckBank } from "../src/lib/reading-check-questions.js";

const kjv = JSON.parse(readFileSync(new URL("../src/assets/bible/kjv.json", import.meta.url), "utf8"));
const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
const lines = ["id,plan_id,day_number,prompt,options,correct_index,reference"];
for (const r of buildReadingCheckBank(kjv)) {
  lines.push([r.id, r.plan_id, r.day_number, cell(r.prompt), cell(JSON.stringify(r.options)), r.correct_index, cell(r.reference)].join(","));
}
process.stdout.write(lines.join("\n") + "\n");
