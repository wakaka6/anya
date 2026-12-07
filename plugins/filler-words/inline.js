// Filler words: drops spoken hesitations ("呃，明天开会", "饿，我想想",
// "开会，嗯，记得带周报") and trailing modal particles ("今天好热啊。") without
// cutting words inside normal phrases ("我饿了", "我好饿。", "预算金额。").
// Runs inline in QuickJS: one file, no imports.

const DEFAULT_WORDS = [
  "嗯",
  "呃",
  "饿",
  "额",
  "啊",
  "哦",
  "唉",
  "哎",
  "那个",
  "就是说",
  "um",
  "uh",
  "er",
  "erm",
];

const DEFAULT_PARTICLES = ["啊", "呀", "哦", "啦"];

// Horizontal whitespace only; line breaks are kept intact.
const HS = "[ \\t\\u3000]";
// Clause-level pause marks (never sentence enders).
const PAUSE = "(?:[，,、；;：:]|……|\\.{3}|——|--)";
// Sentence-ending marks.
const END = "[。.！!？?]";
// Opening and closing brackets or quotes that can sit next to a filler.
const OPEN = "[（(\\[【「『“\"‘']";
const CLOSE = "[）)\\]】」』”\"’']";
// Characters that mark a clause boundary, not part of a preceding word.
const NON_CONTENT = "\\s，,、；;：:。.！!？?~～…—\\-（(\\[【「『“\"‘'）)\\]】」』”\"’'";
// What may follow a trailing modal particle.
const TRAIL_AFTER = "(?:[，,、；;：:。.！!？?~～]|……|\\.{3}|[）)\\]】」』”\"’']|\\r?\\n|$)";

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseList(raw, fallback) {
  if (raw === undefined || raw === null) return [...fallback].sort((a, b) => b.length - a.length);
  const trimmed = String(raw).trim();
  if (!trimmed) return [...fallback].sort((a, b) => b.length - a.length);
  if (trimmed === "-") return [];
  const unique = new Set();
  for (const part of trimmed.split(/[,，、;；\n]/)) {
    const word = part.trim();
    if (word) unique.add(word);
  }
  return [...unique].sort((a, b) => b.length - a.length);
}

function compile(wordsRaw, particlesRaw) {
  const words = parseList(wordsRaw, DEFAULT_WORDS);
  const particles = parseList(particlesRaw, DEFAULT_PARTICLES);

  let pauseRules = [];
  if (words.length) {
    const w = words.map(escapeRegExp).join("|");
    pauseRules = [
      // Standalone filler sentence after start, newline or sentence end:
      // "呃。" -> "", "第一句。呃。第二句。" -> "第一句。第二句。".
      [
        new RegExp(`(^|\\n|${END}${HS}*)${HS}*(?:${w})${HS}*${END}+${HS}*`, "gi"),
        "$1",
      ],
      // Leading filler with a pause mark or horizontal space:
      // "饿，明天开会" -> "明天开会", "第一行。\n呃，第二行" -> "第一行。\n第二行".
      [
        new RegExp(
          `(^|\\n|${END}${HS}*|${OPEN}${HS}*)${HS}*(?:${w})(?:${HS}*${PAUSE}${HS}*|${HS}+)`,
          "gi",
        ),
        "$1",
      ],
      // Bare filler alone at start, after sentence end, or inside brackets:
      // "呃" -> "", "第一句。呃" -> "第一句。".
      [
        new RegExp(
          `(^|\\n|${END}${HS}*|${OPEN}${HS}*)${HS}*(?:${w})${HS}*(?=$|\\r?\\n|${CLOSE})`,
          "gi",
        ),
        "$1",
      ],
      // Trailing filler after a pause mark (before end, closing mark or newline):
      // "我们明天，呃。" -> "我们明天。", "第一句，呃，" -> "第一句".
      [
        new RegExp(
          `${HS}*${PAUSE}${HS}*(?:${w})(?:${HS}*${PAUSE})?${HS}*(?=$|\\r?\\n|${END}|${CLOSE})`,
          "gi",
        ),
        "",
      ],
      // Mid-sentence filler between pause marks, or pause mark then space:
      // "开会，呃，记得" -> "开会，记得", "I think, um, we go." -> "I think, we go.".
      [
        new RegExp(
          `(${PAUSE}${HS}*)(?:${w})(?:${HS}*${PAUSE}${HS}*|${HS}+)`,
          "gi",
        ),
        "$1",
      ],
      // Mid-sentence filler after a space and before a pause mark:
      // "我们明天 呃，记得" -> "我们明天，记得", "hello um, world" -> "hello, world".
      [
        new RegExp(`${HS}+(?:${w})${HS}*(?=${PAUSE})`, "gi"),
        "",
      ],
      // Mid-sentence filler surrounded by spaces:
      // "I think um we go." -> "I think we go.".
      [
        new RegExp(`(${HS})(?:${w})${HS}+`, "gi"),
        "$1",
      ],
      // Trailing filler after a space:
      // "我们明天 呃。" -> "我们明天。", "I think so um." -> "I think so.".
      [
        new RegExp(`${HS}+(?:${w})${HS}*(?=$|\\r?\\n|${END}|${CLOSE})`, "gi"),
        "",
      ],
    ];
  }

  const particleRules = [];
  if (particles.length) {
    const ascii = particles.filter((p) => /^[A-Za-z0-9]/.test(p));
    const nonAscii = particles.filter((p) => !/^[A-Za-z0-9]/.test(p));
    if (nonAscii.length) {
      const p = nonAscii.map(escapeRegExp).join("|");
      particleRules.push([
        new RegExp(`([^${NON_CONTENT}])(?:${p})(?=${HS}*${TRAIL_AFTER})`, "g"),
        "$1",
      ]);
    }
    if (ascii.length) {
      const p = ascii.map(escapeRegExp).join("|");
      // After an ASCII word, require a space so "la" never cuts "umbrella.".
      particleRules.push([
        new RegExp(`([A-Za-z0-9])${HS}+(?:${p})(?=${HS}*${TRAIL_AFTER})`, "gi"),
        "$1",
      ]);
      // After CJK/non-ASCII text, space before an ASCII particle is optional.
      particleRules.push([
        new RegExp(`([^\\x00-\\x7f${NON_CONTENT}])${HS}*(?:${p})(?=${HS}*${TRAIL_AFTER})`, "gi"),
        "$1",
      ]);
    }
  }

  return { pauseRules, particleRules };
}

let cachedWords;
let cachedParticles;
let cached = compile(undefined, undefined);

export function transform(text, ctx) {
  const wordsRaw = ctx?.settings?.words;
  const particlesRaw = ctx?.settings?.particles;
  if (wordsRaw !== cachedWords || particlesRaw !== cachedParticles) {
    cached = compile(wordsRaw, particlesRaw);
    cachedWords = wordsRaw;
    cachedParticles = particlesRaw;
  }

  let out = text;
  if (cached.pauseRules.length) {
    for (let pass = 0; pass < 16; pass += 1) {
      const before = out;
      for (const [pattern, replacement] of cached.pauseRules) {
        out = out.replace(pattern, replacement);
      }
      if (out === before) break;
    }
  }

  for (const [pattern, replacement] of cached.particleRules) {
    out = out.replace(pattern, replacement);
  }

  return out === text ? text : out.trim();
}
