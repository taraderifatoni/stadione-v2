#!/usr/bin/env node
// JUARA v0.2.1 visual capture runner: 8 screens x 4 viewports.
// Real mode uses agent-browser and writes a named folder, MANIFEST.md and SHA256SUMS.txt.
// --dry-run only prints the exact planned filenames; it never launches a browser and never writes files.
import { spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";

const VIEWPORTS = [
  { label: "1440", width: 1440, height: 900 },
  { label: "1024", width: 1024, height: 768 },
  { label: "768", width: 768, height: 1024 },
  { label: "390", width: 390, height: 844 },
];

// Steps use agent-browser semantic locators after `snapshot -i`.
// Keep them as arrays of arguments (no shell) so refs/quotes cannot be misread.
const SCREENS = [
  { id: "login", route: "/juara/login", state: "initial + keyboard focus", steps: [] },
  { id: "signup", route: "/juara/signup", state: "initial + validation", steps: [] },
  { id: "rd", route: "/juara", state: "Ruang Direksi loaded (QA club)", steps: [] },
  { id: "inspector", route: "/juara", state: "master + inspector open", steps: [["find", "role", "button", "click", "--name", "Buka"]] },
  { id: "vision", route: "/juara/vision", state: "Owner Vision step 1", steps: [] },
  { id: "playbooks", route: "/juara/playbooks", state: "arsip playbook", steps: [] },
  { id: "unavailable", route: "/juara/inbox", state: "modul belum tersedia / no-access", steps: [] },
  { id: "mobilenav", route: "/juara", state: "bottom nav + drawer", steps: [["find", "role", "button", "click", "--name", "Modul"]] },
];

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
function flag(name, fallback) {
  const i = argv.indexOf(name);
  if (i === -1 || !argv[i + 1]) return fallback;
  return argv[i + 1];
}

const root = resolve(process.cwd());
const outRel = flag("--out", `docs/qa/screenshots/v0.2.1-capture/${folderStamp()}`);
const outDir = resolve(root, outRel);
const baseUrl = flag("--base-url", "http://127.0.0.1:3000").replace(/\/$/, "");
const session = flag("--session", "juara-v021");

function folderStamp() {
  // WIB timestamp from machine clock, no network.
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16).replace(/[-:T]/g, "").replace("Z", "");
}

function nowIso() {
  try {
    return execFileSync("date", ["-Is"], { encoding: "utf8" }).trim();
  } catch {
    return new Date().toISOString();
  }
}

function plan() {
  const rows = [];
  for (const screen of SCREENS) {
    for (const vp of VIEWPORTS) {
      rows.push({
        screen,
        vp,
        filename: `${screen.id}-${vp.label}.png`,
        rel: `${outRel}/${screen.id}-${vp.label}.png`,
        url: `${baseUrl}${screen.route}`,
      });
    }
  }
  return rows;
}

function runCommand(args, log) {
  const line = `${nowIso()} | ${args.join(" ")}`;
  const res = spawnSync(args[0], args.slice(1), { encoding: "utf8", env: process.env });
  const exit = res.status === null ? 1 : res.status;
  log.push(`${line} | exit=${exit}`);
  if (exit !== 0) {
    const err = (res.stderr || res.stdout || "").trim();
    throw new Error(`command failed (exit ${exit}): ${args.join(" ")}${err ? `\n${err}` : ""}`);
  }
  return res.stdout ?? "";
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function writeArtifacts(rows, log) {
  const sums = rows.map((r) => `${sha256(join(outDir, r.filename))}  ${r.filename}`).join("\n") + "\n";
  writeFileSync(join(outDir, "SHA256SUMS.txt"), sums, "utf8");

  const commit = (() => {
    try {
      return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    } catch {
      return "UNKNOWN";
    }
  })();

  const lines = [
    "# MANIFEST — JUARA v0.2.1 visual capture",
    "",
    `- Checkpoint: JUARA v0.2.1 capture — build commit \`${commit}\``,
    `- Lingkungan: local — \`${baseUrl}\` (worktree PM milik sendiri; bukan produksi)`,
    `- Capture: \`${nowIso()}\` Asia/Jakarta (WIB); browser agent-browser; session \`${session}\``,
    `- Acuan: \`docs/juara/design/chatgpt/deliverables/v0.2.1/prototype.html\` + \`docs/VISUAL_ACCEPTANCE_STANDARD.md\``,
    `- Rumus file: 8 layar × 4 viewport = ${rows.length} PNG`,
    "- Review: **VISUAL REVIEW PENDING** — PM tidak menandatangani sebagai reviewer",
    "- Deviasi: tidak dideklarasikan oleh skrip; reviewer wajib membuka gambar aktual",
    "",
    "| File | Viewport | Route | State | sha256 |",
    "|---|---|---|---|---|",
  ];
  for (const r of rows) {
    lines.push(`| ${r.filename} | ${r.vp.width}x${r.vp.height} | ${r.screen.route} | ${r.screen.state} | ${sha256(join(outDir, r.filename))} |`);
  }
  lines.push("", "## Command log", "", "Setiap baris: jam date -Is | command | exit code.", "", ...log.map((l) => `- ${l}`), "");
  writeFileSync(join(outDir, "MANIFEST.md"), lines.join("\n"), "utf8");
}

function printDryRun() {
  const rows = plan();
  console.log(`DRY-RUN ${nowIso()} — folder: ${outRel}`);
  console.log(`DRY-RUN base-url: ${baseUrl} — session: ${session}`);
  console.log("DRY-RUN browser: NOT LAUNCHED — no files written");
  for (const r of rows) console.log(`PLAN ${r.rel} | ${r.vp.width}x${r.vp.height} | ${r.url} | ${r.screen.state}`);
  console.log(`DRY-RUN planned-files=${rows.length}`);
  console.log("DRY-RUN artifacts-when-executed: MANIFEST.md, SHA256SUMS.txt, capture.log");
}

function realRun() {
  const rows = plan();
  const check = spawnSync("sh", ["-lc", "command -v agent-browser"], { encoding: "utf8" });
  if (check.status !== 0) throw new Error("agent-browser tidak ditemukan di PATH");
  mkdirSync(outDir, { recursive: true });
  const log = [];
  for (const r of rows) {
    const path = join(outDir, r.filename);
    const prefix = ["--session", session];
    runCommand(["agent-browser", ...prefix, "open", r.url], log);
    runCommand(["agent-browser", ...prefix, "viewport", String(r.vp.width), String(r.vp.height)], log);
    runCommand(["agent-browser", ...prefix, "snapshot", "-i"], log);
    for (const step of r.screen.steps) runCommand(["agent-browser", ...prefix, ...step], log);
    runCommand(["agent-browser", ...prefix, "wait", "--load", "networkidle"], log);
    runCommand(["agent-browser", ...prefix, "screenshot", path], log);
  }
  writeArtifacts(rows, log);
  writeFileSync(join(outDir, "capture.log"), log.join("\n") + "\n", "utf8");
  console.log(`CAPTURE-DONE ${nowIso()} folder=${outRel} files=${rows.length} state=VISUAL_REVIEW_PENDING`);
}

try {
  if (dryRun) printDryRun();
  else realRun();
} catch (err) {
  console.error(`CAPTURE-FAIL ${nowIso()} :: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
