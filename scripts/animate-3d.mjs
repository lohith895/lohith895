// Makes the one-shot "grow" animations in the 3D contribution SVG loop forever:
// bars rise -> hold -> sink, radar expands -> holds -> shrinks, pie fades in -> out.
import { readFileSync, writeFileSync } from "node:fs";

const files = process.argv.slice(2);
const DUR = "9s";
const RISE = 0.3; // fraction of the cycle spent growing
const HOLD = 0.82; // fraction at which shrinking starts

const loop = (values) => {
  const v = values.split(";");
  const n = v.length;
  const up = v.map((_, i) => ((RISE * i) / (n - 1)).toFixed(4));
  const down = v.map((_, i) => (HOLD + ((1 - HOLD) * i) / (n - 1)).toFixed(4));
  return {
    values: [...v, ...[...v].reverse()].join(";"),
    keyTimes: [...up, ...down].join(";"),
  };
};

for (const f of files) {
  let svg = readFileSync(f, "utf8");
  let count = 0;
  svg = svg.replace(
    /(<animate(?:Transform)?\b[^>]*?)values="([^"]+)" dur="3s" repeatCount="1"/g,
    (_, head, values) => {
      count++;
      const l = loop(values);
      return `${head}values="${l.values}" keyTimes="${l.keyTimes}" dur="${DUR}" repeatCount="indefinite"`;
    }
  );
  writeFileSync(f, svg);
  console.log(`${f}: looped ${count} animations`);
}
