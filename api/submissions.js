import { readFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import {
  acceptSubmission,
  submissionConfiguration,
} from "../server/submissions.js";

let stationIds;

async function getStationIds() {
  if (!stationIds) {
    const data = JSON.parse(
      await readFile(
        join(process.cwd(), "public", "geography", "stations.geojson"),
        "utf8",
      ),
    );
    stationIds = new Set(
      data.features.map(({ properties }) => properties.stationId),
    );
  }
  return stationIds;
}

function send(response, status, payload) {
  response.statusCode = status;
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(payload));
}

export default async function submissions(request, response) {
  const config = submissionConfiguration(process.env);
  if (!config)
    return send(response, 503, { error: "Submissions are disabled." });
  if (request.method === "GET") {
    return send(response, 200, {
      enabled: true,
      inviteRequired: Boolean(config.invite),
    });
  }
  if (request.method !== "POST") {
    response.setHeader("Allow", "GET, POST");
    return send(response, 405, { error: "Method not allowed." });
  }
  try {
    const [status, body] = await acceptSubmission(
      request,
      await getStationIds(),
      config,
    );
    return send(response, status, body);
  } catch {
    return send(response, 503, {
      error: "The submission service is temporarily unavailable.",
    });
  }
}
