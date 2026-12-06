import { Buffer } from "node:buffer";
import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";
import { get, put } from "@vercel/blob";

export const maxPhotoBytes = 4 * 1024 * 1024;
const maxBodyBytes = maxPhotoBytes + 16 * 1024;
const pngStart = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const pngEnd = Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
const privateWrite = {
  access: "private",
  addRandomSuffix: false,
  allowOverwrite: false,
};

export function submissionConfiguration(env) {
  if (
    env.VERCEL_ENV !== "production" ||
    env.SUBMISSIONS_ENABLED !== "true" ||
    !env.BLOB_READ_WRITE_TOKEN ||
    !env.TURNSTILE_SECRET_KEY ||
    !env.SUBMISSIONS_HOSTNAME ||
    !env.SUBMISSIONS_RATE_SALT ||
    !env.VITE_TURNSTILE_SITE_KEY
  )
    return null;
  return {
    token: env.BLOB_READ_WRITE_TOKEN,
    secret: env.TURNSTILE_SECRET_KEY,
    hostname: env.SUBMISSIONS_HOSTNAME,
    salt: env.SUBMISSIONS_RATE_SALT,
    invite: env.SUBMISSIONS_INVITE_CODE,
  };
}

export function imageType(bytes, type) {
  if (
    type === "image/png" &&
    bytes.subarray(0, 8).equals(pngStart) &&
    bytes.subarray(-12).equals(pngEnd)
  )
    return "png";
  if (
    type === "image/jpeg" &&
    bytes.length > 4 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255 &&
    bytes.at(-2) === 255 &&
    bytes.at(-1) === 217
  )
    return "jpg";
  return null;
}

function sameInvite(actual, expected) {
  return timingSafeEqual(
    createHash("sha256").update(actual).digest(),
    createHash("sha256").update(expected).digest(),
  );
}

async function readForm(request) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.startsWith("multipart/form-data;")) return null;
  if (Number(request.headers["content-length"]) > maxBodyBytes) return null;
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) return null;
    chunks.push(chunk);
  }
  try {
    return await new globalThis.Response(Buffer.concat(chunks), {
      headers: { "Content-Type": contentType },
    }).formData();
  } catch {
    return null;
  }
}

async function takeRateSlot(ip, type, limit, config) {
  const hour = Math.floor(Date.now() / 3600000);
  const identity = createHmac("sha256", config.salt)
    .update(`${hour}:${ip}`)
    .digest("hex");
  const path = `limits/${hour}/${identity}-${type}.json`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const existing = await get(path, {
      access: "private",
      token: config.token,
      useCache: false,
    });
    if (existing && existing.statusCode !== 200)
      throw new Error("Rate counter unavailable");
    const count = existing
      ? await new globalThis.Response(existing.stream).json()
      : 0;
    if (!Number.isSafeInteger(count) || count < 0)
      throw new Error("Invalid rate counter");
    if (count >= limit) return false;
    try {
      await put(path, JSON.stringify(count + 1), {
        ...privateWrite,
        token: config.token,
        contentType: "application/json",
        ttlDays: 1,
        ...(existing
          ? { ifMatch: existing.blob.etag, allowOverwrite: true }
          : {}),
      });
      return true;
    } catch (error) {
      if (attempt === 3) throw error;
    }
  }
  return false;
}

async function verifyTurnstile(token, ip, config) {
  const result = await globalThis.fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new globalThis.URLSearchParams({
        secret: config.secret,
        response: token,
        remoteip: ip,
      }),
      signal: globalThis.AbortSignal.timeout(6000),
    },
  );
  if (!result.ok) throw new Error("Verification service unavailable");
  const verification = await result.json();
  return (
    verification.success === true &&
    verification.action === "atlas-submit" &&
    verification.hostname === config.hostname
  );
}

async function storeSubmission(photo, details, config) {
  const id = randomUUID();
  const imagePath = `pending/${id}/photo.${details.extension}`;
  const options = { ...privateWrite, token: config.token };
  await put(imagePath, photo, { ...options, contentType: details.contentType });
  await put(
    `pending/${id}/metadata.json`,
    JSON.stringify({
      ...details,
      id,
      status: "pending",
      receivedAt: new Date().toISOString(),
      imagePath,
      sha256: createHash("sha256").update(photo).digest("hex"),
    }),
    { ...options, contentType: "application/json" },
  );
}

const submissionServices = { takeRateSlot, verifyTurnstile, storeSubmission };

export async function acceptSubmission(
  request,
  stations,
  config,
  services = submissionServices,
) {
  const ip = request.headers["x-vercel-forwarded-for"];
  if (typeof ip !== "string" || !isIP(ip))
    return [403, { error: "This request could not be verified." }];
  if (request.headers.origin !== `https://${config.hostname}`)
    return [403, { error: "This request could not be verified." }];
  if (!(await services.takeRateSlot(ip, "attempt", 10, config)))
    return [429, { error: "Too many attempts. Try again later." }];

  const form = await readForm(request);
  if (!form)
    return [400, { error: "Submit a JPG or PNG photograph of at most 4 MiB." }];
  const readText = (field) =>
    typeof form.get(field) === "string" ? form.get(field).trim() : "";
  const stationId = readText("stationId");
  const description = readText("description");
  const feelings = readText("feelings");
  const token = readText("turnstile");
  const invite = readText("invite");
  const photo = form.get("photo");
  if (
    !stations.has(stationId) ||
    !description ||
    description.length > 500 ||
    feelings.length > 300 ||
    readText("researchConsent") !== "yes" ||
    !photo ||
    typeof photo === "string" ||
    !photo.size ||
    photo.size > maxPhotoBytes
  )
    return [
      400,
      { error: "Check the station, description, consent and photo size." },
    ];
  if (
    config.invite &&
    (!invite || invite.length > 128 || !sameInvite(invite, config.invite))
  )
    return [403, { error: "The invitation code is invalid." }];
  const bytes = Buffer.from(await photo.arrayBuffer());
  const extension = imageType(bytes, photo.type);
  if (!extension)
    return [400, { error: "Only valid JPG and PNG photographs are accepted." }];
  if (
    !token ||
    token.length > 2048 ||
    !(await services.verifyTurnstile(token, ip, config))
  )
    return [
      403,
      { error: "Verification expired or failed. Please verify again." },
    ];
  if (!(await services.takeRateSlot(ip, "submitted", 5, config)))
    return [429, { error: "You have reached the hourly submission limit." }];

  await services.storeSubmission(
    bytes,
    {
      stationId,
      description,
      feelings: feelings || null,
      researchConsent: true,
      publicDisplayPermission: readText("publicDisplay") === "yes",
      extension,
      contentType: photo.type,
    },
    config,
  );
  return [201, { received: true }];
}
