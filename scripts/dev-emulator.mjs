import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = resolve(ROOT, ".env.emulator.local");
const NEXT_BIN = resolve(ROOT, "node_modules/next/dist/bin/next");
const EMULATOR_PROJECT_ID = "demo-truz";
const PRODUCTION_PROJECT_ID = "truz-befa5";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parseEnvFile(contents) {
  const parsed = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    parsed[key] = value;
  }
  return parsed;
}

function applyEmulatorEnv(parsed) {
  for (const [key, value] of Object.entries(parsed)) {
    process.env[key] = value;
  }
}

function assertSafeEmulatorEnv() {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const emulatorFlag = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS?.trim() ?? "";

  if (projectId === PRODUCTION_PROJECT_ID) {
    fail("本番Firebaseの projectId が残っています。Emulator用Next.jsは起動しません。");
  }
  if (projectId !== EMULATOR_PROJECT_ID) {
    fail("NEXT_PUBLIC_FIREBASE_PROJECT_ID が demo-truz ではありません。起動しません。");
  }
  if (emulatorFlag !== "true") {
    fail("NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true ではありません。起動しません。");
  }
}

if (!existsSync(ENV_FILE)) {
  fail(".env.emulator.local が見つかりません。Emulator用Next.jsは起動しません。");
}

if (!existsSync(NEXT_BIN)) {
  fail("Next.js の起動ファイルが見つかりません。");
}

const parsed = parseEnvFile(readFileSync(ENV_FILE, "utf8"));
if (parsed.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() !== EMULATOR_PROJECT_ID) {
  fail(".env.emulator.local の projectId が demo-truz ではありません。起動しません。");
}
if (parsed.NEXT_PUBLIC_USE_FIREBASE_EMULATORS?.trim() !== "true") {
  fail(".env.emulator.local で Emulator フラグが有効ではありません。起動しません。");
}

applyEmulatorEnv(parsed);
assertSafeEmulatorEnv();

const child = spawn(
  process.execPath,
  [NEXT_BIN, "dev", "--turbopack", "--port", "3001"],
  {
    cwd: ROOT,
    env: process.env,
    stdio: "inherit",
  },
);

const shutdown = (signal) => {
  if (!child.killed) child.kill(signal);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

child.on("error", (error) => {
  fail(`Emulator用Next.jsを起動できませんでした。${error.message}`);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.exit(1);
  }
  process.exit(code ?? 1);
});
