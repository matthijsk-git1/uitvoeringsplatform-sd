#!/usr/bin/env node
// PreToolUse-hook: houdt specificaties, golden cases en de Claude Code-instellingen
// alleen-lezen voor de agent. Exit 2 blokkeert de actie; stderr gaat terug naar Claude.
// Wijzigen doet een mens, in een eigen editor, met review in de pull request.

import { relative, resolve, isAbsolute } from "node:path";

const BESCHERMD = [
  { patroon: /^tests\/specificaties\//, naam: "specificaties" },
  { patroon: /^docs\/context\/[^/]+\/golden-cases\//, naam: "golden cases" },
  { patroon: /^\.claude\/settings\.json$/, naam: "Claude Code-instellingen" },
  { patroon: /^\.claude\/hooks\//, naam: "Claude Code-hooks" },
];

// Fragmenten om in shell-commando's op te zoeken.
const PAD_FRAGMENTEN = [
  "tests/specificaties",
  "golden-cases",
  ".claude/settings.json",
  ".claude/hooks",
];

// Shell-constructies die bestanden schrijven, verplaatsen of verwijderen.
const SCHRIJVEND = /(>|\btee\b|\bsed\s+-i|\bperl\s+-[a-z]*i|\brm\b|\bmv\b|\bcp\b|\btruncate\b|\bchmod\b|\bln\b|\bgit\s+(checkout|restore|rm|mv|apply|stash)\b|\bpatch\b|\bdd\b|\bawk\b.*-i\s*inplace|writeFile|open\([^)]*['"]w)/;

function lees() {
  return new Promise((ok) => {
    let data = "";
    process.stdin.on("data", (d) => (data += d));
    process.stdin.on("end", () => ok(data));
  });
}

function blokkeer(reden) {
  process.stderr.write(
    `Geblokkeerd: ${reden}\n` +
      "Deze bestanden zijn alleen-lezen voor de agent. Faalt een specificatie, pas dan de code aan. " +
      "Denk je dat de specificatie of golden case zelf fout is: stop en leg het met onderbouwing voor.\n",
  );
  process.exit(2);
}

function projectPad(bestand) {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const absoluut = isAbsolute(bestand) ? bestand : resolve(root, bestand);
  return relative(root, absoluut).split("\\").join("/");
}

const invoer = JSON.parse((await lees()) || "{}");
const tool = invoer.tool_name ?? "";
const args = invoer.tool_input ?? {};

if (tool === "Bash") {
  const commando = String(args.command ?? "");
  const raakt = PAD_FRAGMENTEN.find((f) => commando.includes(f));
  if (raakt && SCHRIJVEND.test(commando)) {
    blokkeer(`shell-commando dat '${raakt}' lijkt te wijzigen.`);
  }
  process.exit(0);
}

const bestand = args.file_path ?? args.notebook_path;
if (bestand) {
  const pad = projectPad(String(bestand));
  const treffer = BESCHERMD.find((b) => b.patroon.test(pad));
  if (treffer) blokkeer(`${pad} hoort bij de ${treffer.naam}.`);
}

process.exit(0);
