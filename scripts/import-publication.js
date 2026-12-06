import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { validateRelease } from "./check-data.js";
import { publicationManifestV2 } from "./publication-schema.js";

const source = process.argv[2] && resolve(process.argv[2]);
if (!source)
  throw new Error(
    "Usage: npm run import:publication -- <approved engine release directory>",
  );
const manifest = JSON.parse(
  await readFile(resolve(source, "manifest.json"), "utf8"),
);
const releaseId = manifest.releaseId;
const validId = new RegExp(publicationManifestV2.properties.releaseId.pattern);
if (
  typeof releaseId !== "string" ||
  !validId.test(releaseId) ||
  /^synthetic[-_]/i.test(releaseId)
) {
  throw new Error("Expected an approved, non-synthetic engine release ID");
}
if (basename(source) !== releaseId || !(await lstat(source)).isDirectory()) {
  throw new Error("Use the original engine release directory");
}
await validateRelease(source, releaseId);

const publicData = fileURLToPath(new URL("../public/data/", import.meta.url));
const releases = resolve(publicData, "releases");
const destination = resolve(releases, releaseId);
await mkdir(releases, { recursive: true });
const staging = await mkdtemp(
  resolve(dirname(publicData.replace(/[\\/]$/, "")), "../.publication-"),
);
try {
  const snapshot = resolve(staging, releaseId);
  await cp(source, snapshot, {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
  await validateRelease(snapshot, releaseId);
  const pointer = resolve(staging, "active-release.json");
  await writeFile(pointer, JSON.stringify({ releaseId }) + "\n", {
    flag: "wx",
  });
  await rename(snapshot, destination);
  await rename(pointer, resolve(publicData, "active-release.json"));
  process.stdout.write(`Imported and activated ${releaseId}.\n`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
