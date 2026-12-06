import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import process from "node:process";
import { del, get, list, put } from "@vercel/blob";

const [action, id, argument] = process.argv.slice(2);
const token = process.env.BLOB_READ_WRITE_TOKEN;
const targets = ["list", "download", "mark", "delete"];
if (!targets.includes(action) || !token)
  throw new Error(
    "Set BLOB_READ_WRITE_TOKEN and use list, download <id> <private-directory>, mark <id> <approved|rejected>, or delete <id> --confirm.",
  );

async function records(prefix) {
  const items = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, token });
    items.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return items;
}

async function read(path) {
  const blob = await get(path, { access: "private", token, useCache: false });
  if (blob?.statusCode !== 200)
    throw new Error("Submission data is unavailable");
  return new globalThis.Response(blob.stream);
}

if (action === "list") {
  const [pending, reviews] = await Promise.all([
    records("pending/"),
    records("reviews/"),
  ]);
  const reviewed = new Set(
    reviews.map(({ pathname }) => pathname.slice("reviews/".length, -5)),
  );
  const result = pending
    .filter(({ pathname }) => pathname.endsWith("/metadata.json"))
    .map(({ pathname, uploadedAt }) => {
      const submission = pathname.split("/")[1];
      return { id: submission, uploadedAt, reviewed: reviewed.has(submission) };
    });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
} else {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id ?? ""))
    throw new Error("Use the submission UUID from list.");
  const metadataPath = `pending/${id}/metadata.json`;
  const reviewPath = `reviews/${id}.json`;
  const metadata = await (await read(metadataPath)).json();
  const { extension, imagePath } = metadata;
  if (
    metadata.id !== id ||
    !["jpg", "png"].includes(extension) ||
    imagePath !== `pending/${id}/photo.${extension}`
  ) {
    throw new Error("The private metadata does not match the submission.");
  }

  if (action === "download") {
    if (!argument)
      throw new Error(
        "Specify a private output directory outside the dashboard checkout.",
      );
    const output = resolve(argument);
    const pathFromCheckout = relative(process.cwd(), output);
    if (
      !isAbsolute(pathFromCheckout) &&
      !/^\.\.(?:[\\/]|$)/.test(pathFromCheckout)
    ) {
      throw new Error(
        "Keep unreviewed contributions outside the dashboard checkout.",
      );
    }
    const photo = Buffer.from(await (await read(imagePath)).arrayBuffer());
    if (createHash("sha256").update(photo).digest("hex") !== metadata.sha256)
      throw new Error("Photograph checksum mismatch");
    const directory = join(output, id);
    await mkdir(output, { recursive: true });
    await mkdir(directory, { mode: 0o700 });
    const options = { flag: "wx", mode: 0o600 };
    await Promise.all([
      writeFile(join(directory, `photo.${extension}`), photo, options),
      writeFile(
        join(directory, "metadata.json"),
        JSON.stringify(metadata, null, 2) + "\n",
        options,
      ),
    ]);
    process.stdout.write(`Verified and exported ${id}.\n`);
  } else if (action === "mark") {
    if (!["approved", "rejected"].includes(argument))
      throw new Error("Choose approved or rejected.");
    await put(
      reviewPath,
      JSON.stringify({
        id,
        decision: argument,
        reviewedAt: new Date().toISOString(),
      }),
      {
        token,
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: false,
      },
    );
    process.stdout.write(`Recorded private review for ${id}.\n`);
  } else {
    if (argument !== "--confirm")
      throw new Error(
        "Pass --confirm to permanently delete this private submission.",
      );
    await del([imagePath, metadataPath, reviewPath], { token });
    process.stdout.write(`Deleted ${id}.\n`);
  }
}
