const string = { type: "string", minLength: 1 };
const count = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const id = { ...count, minimum: 1 };
const date = { type: "string", format: "date-time" };
const number = { type: "number" };
const range = (minimum, maximum) => ({ ...number, minimum, maximum });
const nullable = (schema) => ({ anyOf: [schema, { type: "null" }] });
const list = (items) => ({ type: "array", items });
const fixed = (value) => ({ const: value });
const object = (properties, optional = []) => ({
  type: "object",
  additionalProperties: false,
  properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
});
const mediaPath = (suffix) => ({
  type: "string",
  pattern: `^media/[1-9][0-9]*-[a-f0-9]{64}-${suffix}$`,
});
const station = {
  groupId: string,
  complexId: string,
  name: string,
  lineGroup: string,
};
const scores = {
  exposureCount: count,
  participantCount: count,
  derivedScoreCount: count,
  derivedParticipantCount: count,
  comfort: nullable(range(1, 7)),
  safety: nullable(range(1, 7)),
  satisfaction: nullable(range(0, 1)),
  phase1Stress: nullable(range(0, 1)),
  sis: nullable(number),
  sisComponents: nullable(
    object({ comfort: number, safety: number, stress: number }),
  ),
};
const category = object({
  id: string,
  label: string,
  mentioningResponseCount: id,
  totalMatches: id,
  percentOfValidResponses: range(0, 100),
});
const feelings = {
  exposureCount: count,
  nlpResponseCount: count,
  nlpParticipantCount: count,
  coverage: nullable(range(0, 1)),
  suppressed: { type: "boolean" },
  valence: nullable(range(-1, 1)),
  arousal: nullable(range(0, 1)),
  emotions: list(category),
  topics: list(category),
  words: list(object({ word: string, responseCount: id, occurrences: id })),
};
const targets = { enum: ["comfort", "safety", "satisfaction"] };
const doc = (properties) =>
  object({ schemaVersion: fixed("2.0.0"), ...properties });

export const publicationManifestV2 = object(
  {
    publicationSchemaVersion: fixed("2.0.0"),
    releaseId: {
      type: "string",
      pattern: "^[a-zA-Z0-9][a-zA-Z0-9._-]{1,62}[a-zA-Z0-9_-]$",
    },
    generatedAt: date,
    approvedAt: date,
    phase: string,
    datasetVersion: nullable(string),
    scoreAlgorithmVersion: string,
    nlpExtractorVersion: string,
    approvedModelVersion: nullable(string),
    publicationStatus: { enum: ["preview", "approved"] },
    artifacts: list(
      object({
        path: string,
        sha256: { type: "string", pattern: "^[a-f0-9]{64}$" },
      }),
    ),
    privacy: object({
      minParticipants: { ...count, minimum: 2 },
      minWordResponses: { ...count, minimum: 2 },
      wordPolicy: fixed("phase1-taxonomy-keywords-only"),
    }),
    aggregation: object({
      stationWeighting: fixed("pooled-exposures"),
      sisMethod: fixed("legacy-population-z"),
      stimulusSisPopulation: list(id),
      stationSisPopulation: list(string),
      scoreScales: object({
        comfort: string,
        safety: string,
        satisfaction: string,
        phase1Stress: string,
        sis: string,
      }),
    }),
  },
  ["approvedAt"],
);

export const artifactSchemas = {
  "stations.json": doc({
    stationGroups: list(
      object({
        ...station,
        complexName: string,
        officialStationId: nullable(string),
        officialComplexId: nullable(string),
      }),
    ),
  }),
  "stimuli.json": doc({
    stimuli: list(
      object({
        id,
        groupId: string,
        modality: { enum: ["audio", "image"] },
        mediaVerification: {
          enum: ["verified", "provisional", "ambiguous", null],
        },
        logicalLabel: nullable(string),
        media: {
          anyOf: [
            { type: "null" },
            object({
              thumbnail: mediaPath("thumbnail[.]webp"),
              display: mediaPath("display[.]webp"),
              contentType: fixed("image/webp"),
            }),
            object({
              audio: mediaPath("audio[.]mp3"),
              contentType: fixed("audio/mpeg"),
            }),
          ],
        },
      }),
    ),
  }),
  "station-summaries.json": doc({
    summaries: list(
      object({
        ...station,
        ...scores,
        registeredStimulusCount: count,
        observedStimulusCount: count,
        verifiedMediaCount: count,
        coverage: nullable(range(0, 1)),
        hasApprovedPredictions: { type: "boolean" },
        scoreAlgorithmVersion: string,
        warnings: list({
          enum: [
            "NO_OBSERVATIONS",
            "SMALL_RAW_CELL",
            "SMALL_DERIVED_CELL",
            "INCOMPLETE_DERIVED_SCORES",
            "INCOMPLETE_VERIFIED_MEDIA",
          ],
        }),
      }),
    ),
  }),
  "observed-scores.json": doc({
    scoreAlgorithmVersion: string,
    scores: list(object({ stimulusId: id, groupId: string, ...scores })),
  }),
  "predictions.json": doc({
    predictions: list(
      object({
        id: string,
        modelId: string,
        stimulusId: id,
        predictedAt: date,
        values: {
          oneOf: [
            object({ comfort: range(1, 7) }),
            object({ safety: range(1, 7) }),
            object({ satisfaction: range(0, 1) }),
          ],
        },
        warnings: list(string),
      }),
    ),
  }),
  "model-metadata.json": doc({
    approvedModels: list(
      object({
        id: string,
        modelType: string,
        target: targets,
        featureSchemaVersion: string,
        datasetVersion: string,
        status: fixed("approved"),
        approvedAt: date,
        createdAt: date,
      }),
    ),
  }),
  "analytics/feelings.json": doc({
    nlpExtractorVersion: string,
    stimuli: list(object({ stimulusId: id, ...feelings })),
    stationGroups: list(object({ groupId: string, ...feelings })),
  }),
  "analytics/score-distributions.json": doc({
    stimulusCount: count,
    satisfaction: list(range(0, 1)),
  }),
  "analytics/feature-importance.json": doc({
    models: { type: "array", maxItems: 0 },
  }),
  "analytics/model-performance.json": doc({
    metrics: list(
      object({
        modelId: string,
        split: string,
        metric: string,
        value: nullable(number),
      }),
    ),
  }),
};
