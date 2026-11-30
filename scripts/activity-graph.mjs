// Generates assets/activity.svg — an animated contribution activity chart.
// Replaces the third-party github-readme-activity-graph image, which goes down often.
// Usage: GITHUB_TOKEN=... node scripts/activity-graph.mjs <username> [out]
//        node scripts/activity-graph.mjs --mock [out]   (local preview with fake data)
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const mock = args[0] === "--mock";
const user = mock ? "preview" : args[0];
const out = args[1] || "assets/activity.svg";
const DAYS = 45;

async function fetchDays() {
  if (mock) {
    const today = new Date();
    return Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(today - (DAYS - 1 - i) * 864e5);
      return { date: d.toISOString().slice(0, 10), count: Math.random() < 0.55 ? 0 : Math.floor(Math.random() * 9) };
    });
  }
  const to = new Date();
  const from = new Date(to - (DAYS - 1) * 864e5);
  const query = `query($u:String!,$f:DateTime!,$t:DateTime!){user(login:$u){contributionsCollection(from:$f,to:$t){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { u: user, f: from.toISOString(), t: to.toISOString() } }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount }))
    .slice(-DAYS);
}

const days = await fetchDays();
const total = days.reduce((s, d) => s + d.count, 0);
const max = Math.max(4, ...days.map((d) => d.count));
const yMax = Math.ceil(max / 4) * 4;

const W = 1200, H = 380;
const L = 70, R = 40, T = 95, B = 60;
const cw = W - L - R, ch = H - T - B;
const x = (i) => L + (cw * i) / (days.length - 1);
const y = (v) => T + ch - (ch * v) / yMax;
const pts = days.map((d, i) => [x(i), y(d.count)]);
const base = T + ch;
const f = (n) => n.toFixed(1);

// Catmull-Rom -> cubic Bezier, control points clamped so the curve never dips below 0
let line = `M${f(pts[0][0])} ${f(pts[0][1])}`;
for (let i = 0; i < pts.length - 1; i++) {
  const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
  const c = (v) => Math.min(base, Math.max(T, v));
  const c1 = [p1[0] + (p2[0] - p0[0]) / 6, c(p1[1] + (p2[1] - p0[1]) / 6)];
  const c2 = [p2[0] - (p3[0] - p1[0]) / 6, c(p2[1] - (p3[1] - p1[1]) / 6)];
  line += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
}
const area = `${line} L${f(x(days.length - 1))} ${base} L${L} ${base} Z`;

const mono = `font-family="JetBrains Mono,Fira Code,Consolas,Menlo,monospace"`;
const sans = `font-family="Segoe UI,Ubuntu,Helvetica Neue,Arial,sans-serif"`;
const fmt = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

const grid = [0, 1, 2, 3, 4]
  .map((k) => {
    const v = (yMax / 4) * k, yy = f(y(v));
    return `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#30363d" stroke-dasharray="3 6"/>
<text x="${L - 14}" y="${+yy + 4}" text-anchor="end" font-size="12" fill="#8b949e" ${mono}>${v}</text>`;
  })
  .join("\n");

const xLabels = days
  .map((d, i) => (i % 5 === 0 || i === days.length - 1 ? `<text x="${f(x(i))}" y="${base + 26}" text-anchor="middle" font-size="12" fill="#8b949e" ${mono}>${fmt(d.date)}</text>` : ""))
  .join("\n");

const DUR = 10; // seconds per full cycle
const peak = days.reduce((b, d, i) => (d.count > days[b].count ? i : b), 0);
const dots = days
  .map((d, i) => {
    if (!d.count) return "";
    const t = (0.35 * i) / (days.length - 1); // appear as the line passes
    return `<circle cx="${f(pts[i][0])}" cy="${f(pts[i][1])}" r="4.5" fill="#f778ba" stroke="#0b0f19" stroke-width="2" opacity="0">
<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;${t.toFixed(3)};${(t + 0.03).toFixed(3)};0.9;1" dur="${DUR}s" repeatCount="indefinite"/></circle>`;
  })
  .join("\n");

const pk = pts[peak];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b0f19"/><stop offset="1" stop-color="#140a33"/></linearGradient>
<linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a371f7" stop-opacity=".55"/><stop offset="1" stop-color="#a371f7" stop-opacity="0"/></linearGradient>
<linearGradient id="stroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#58a6ff"/><stop offset=".5" stop-color="#a371f7"/><stop offset="1" stop-color="#f778ba"/></linearGradient>
<linearGradient id="title" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f778ba"/><stop offset=".5" stop-color="#a371f7"/><stop offset="1" stop-color="#f778ba"/>
<animateTransform attributeName="gradientTransform" type="translate" values="-1 0;1 0" dur="5s" repeatCount="indefinite"/></linearGradient>
<linearGradient id="scan" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a371f7" stop-opacity="0"/><stop offset="1" stop-color="#a371f7" stop-opacity=".18"/></linearGradient>
<filter id="glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<clipPath id="plot"><rect x="${L}" y="${T - 10}" width="${cw}" height="${ch + 10}"/></clipPath>
</defs>
<rect width="${W}" height="${H}" rx="18" fill="url(#bg)"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="none" stroke="#30363d"/>
<text x="${L}" y="48" font-size="24" font-weight="700" fill="url(#title)" ${sans}>Contribution activity</text>
<text x="${L}" y="72" font-size="13" fill="#8b949e" ${mono}>last ${DAYS} days · ${total} contributions · peak ${days[peak].count} on ${fmt(days[peak].date)}</text>
<g transform="translate(${W - R - 150} 40)">
<circle cx="6" cy="0" r="5" fill="#3fb950"><animate attributeName="opacity" values="1;.25;1" dur="1.6s" repeatCount="indefinite"/></circle>
<text x="20" y="5" font-size="13" fill="#3fb950" ${mono}>auto-updated</text>
</g>
${grid}
${xLabels}
<g clip-path="url(#plot)">
<path d="${area}" fill="url(#area)" opacity="0">
<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.2;0.4;0.9;1" dur="${DUR}s" repeatCount="indefinite"/></path>
<path d="${line}" fill="none" stroke="url(#stroke)" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" filter="url(#glow)">
<animate attributeName="stroke-dashoffset" values="1;0;0;1" keyTimes="0;0.35;0.9;1" dur="${DUR}s" repeatCount="indefinite"/></path>
<rect x="${L - 120}" y="${T - 10}" width="120" height="${ch + 10}" fill="url(#scan)">
<animate attributeName="x" values="${L - 120};${W - R};${W - R}" keyTimes="0;0.35;1" dur="${DUR}s" repeatCount="indefinite"/></rect>
</g>
${dots}
${days[peak].count ? `<circle cx="${f(pk[0])}" cy="${f(pk[1])}" r="5" fill="none" stroke="#f778ba" stroke-width="2">
<animate attributeName="r" values="5;18" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.8s" repeatCount="indefinite"/></circle>` : ""}
</svg>
`;
writeFileSync(out, svg);
console.log(`wrote ${out}: ${days.length} days, ${total} contributions`);
