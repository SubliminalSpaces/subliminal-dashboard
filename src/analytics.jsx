import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import {
  getPublication,
  getStations,
  matchResearch,
  routes,
  score,
} from "./data.js";
import { Feelings, metricLabels, ScoreGrid } from "./findings.jsx";
import StationPicker from "./station-picker.jsx";
import { Empty, Page, useResource } from "./ui.jsx";

async function loadAnalytics() {
  const publication = await getPublication();
  if (!publication) return null;
  const [
    stations,
    feelings,
    distributions,
    performance,
    importance,
    models,
    predictions,
    scores,
  ] = await Promise.all([
    getStations(),
    publication.json("analytics/feelings.json"),
    publication.json("analytics/score-distributions.json"),
    publication.json("analytics/model-performance.json"),
    publication.json("analytics/feature-importance.json"),
    publication.json("model-metadata.json"),
    publication.json("predictions.json"),
    publication.json("observed-scores.json"),
  ]);
  const { mapped, unresolved } = matchResearch(
    publication.groups,
    stations.features,
  );
  const boroughByGroup = new Map();
  for (const { properties } of stations.features) {
    for (const group of mapped.get(properties.stationId) ?? [])
      boroughByGroup.set(group.groupId, properties.borough);
  }
  const groupOptions = publication.groups.map((group) => {
    const suffix = ` — ${group.lineGroup}`;
    return {
      id: group.groupId,
      name: group.name.endsWith(suffix)
        ? group.name.slice(0, -suffix.length)
        : group.name,
      selectedLabel: group.name,
      complexName: group.complexName,
      borough: boroughByGroup.get(group.groupId),
      line: group.lineGroup,
      services: group.lineGroup
        .split(/[\s/]+/)
        .filter((service) => Object.hasOwn(routes, service)),
    };
  });
  const summarizedGroups = new Set(
    publication.summaries.map(({ groupId }) => groupId),
  );
  return {
    publication,
    feelings,
    distributions,
    performance,
    importance,
    models,
    predictions,
    scores,
    groupOptions,
    comparisonOptions: groupOptions.filter(({ id }) =>
      summarizedGroups.has(id),
    ),
    unresolved,
  };
}

function Satisfaction({ data }) {
  const bins = [0, 0, 0, 0, 0];
  for (const value of data.satisfaction)
    bins[Math.min(Math.floor(value * bins.length), bins.length - 1)] += 1;
  const largest = Math.max(...bins, 1);
  if (!data.satisfaction.length)
    return <Empty title="No released satisfaction values" />;
  return (
    <figure className="histogram">
      <figcaption>
        {data.stimulusCount} released stimuli · unit of analysis: stimulus
      </figcaption>
      <ol>
        {bins.map((count, i) => (
          <li key={i}>
            <span className="mono">{count}</span>
            <i
              aria-hidden="true"
              style={{ height: `${(count / largest) * 100}%` }}
            />
            <small>
              {(i / 5).toFixed(1)}–{((i + 1) / 5).toFixed(1)}
            </small>
          </li>
        ))}
      </ol>
      <p>
        Lower satisfaction <span>Higher satisfaction</span>
      </p>
    </figure>
  );
}

function Comparisons({ summaries, options }) {
  const [first, setFirst] = useState(summaries[0]?.groupId ?? "");
  const [second, setSecond] = useState(summaries[1]?.groupId ?? "");
  if (!summaries.length)
    return <Empty title="No released station-group scores" />;
  return (
    <div className="compare-grid station-comparisons">
      {[
        [first, setFirst, "First group"],
        [second, setSecond, "Second group"],
      ].map(([id, set, label]) => {
        const current = summaries.find((row) => row.groupId === id);
        return (
          <div key={label}>
            <StationPicker
              items={options}
              label={label}
              value={id}
              onSelect={set}
              clearLabel="Clear selection"
            />
            <ScoreGrid
              row={current}
              keys={["comfort", "safety", "satisfaction"]}
            />
            <p className="muted">
              {current
                ? `${current.participantCount} distinct participants · ${current.exposureCount} exposures`
                : "Choose a station group to compare."}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function ModelResults({
  models,
  predictions,
  scores,
  performance,
  importance,
}) {
  const [target, setTarget] = useState("satisfaction");
  const [selectedModel, setSelectedModel] = useState("");
  const matching = models.approvedModels.filter(
    (model) => model.target === target,
  );
  const model =
    matching.find((item) => item.id === selectedModel) ?? matching[0];
  const byStimulus = new Map(scores.scores.map((row) => [row.stimulusId, row]));
  const rows = model
    ? predictions.predictions.filter((row) => row.modelId === model.id)
    : [];
  return (
    <>
      <div className="compare-grid">
        <label>
          Metric
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          >
            {["comfort", "safety", "satisfaction"].map((key) => (
              <option key={key} value={key}>
                {metricLabels[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Approved model
          <select
            value={model?.id ?? ""}
            onChange={(event) => setSelectedModel(event.target.value)}
          >
            {matching.length ? (
              matching.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id}
                </option>
              ))
            ) : (
              <option value="">No approved model</option>
            )}
          </select>
        </label>
      </div>
      {model && (
        <p className="muted">
          {model.modelType} · Training dataset {model.datasetVersion}
        </p>
      )}
      {rows.length ? (
        <div className="table-wrap">
          <table>
            <caption>Observed and predicted scores by stimulus</caption>
            <thead>
              <tr>
                <th>Stimulus</th>
                <th>Observed</th>
                <th>Predicted</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">#{row.stimulusId}</th>
                  <td>{score(byStimulus.get(row.stimulusId)?.[target])}</td>
                  <td>{score(row.values[target])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No approved predictions for this metric" />
      )}
      <h3>Model evaluation</h3>
      {performance.metrics.length ? (
        <div className="table-wrap">
          <table>
            <caption>Published model metrics by evaluation split</caption>
            <thead>
              <tr>
                <th>Model</th>
                <th>Split</th>
                <th>Metric</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {performance.metrics.map((row, i) => (
                <tr key={i}>
                  <th scope="row">{row.modelId}</th>
                  <td>{row.split}</td>
                  <td>{row.metric}</td>
                  <td>{score(row.value, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No approved evaluation metrics" />
      )}
      <h3>Feature importance</h3>
      {!importance.models.length && (
        <Empty title="Feature importance is unavailable">
          The engine release includes no feature-attribution results.
        </Empty>
      )}
    </>
  );
}

export default function Analytics() {
  const load = useCallback(loadAnalytics, []);
  const result = useResource(load);
  const [feelingsGroup, setFeelingsGroup] = useState("");
  const data = result.value;
  const group =
    data?.publication.groups.find(({ groupId }) => groupId === feelingsGroup) ??
    data?.publication.groups[0];
  return (
    <Page
      category="Research findings"
      title="Research analytics"
      description="Inspect published station-group scores, text-response measures, and approved model results."
    >
      {result.loading ? (
        <p role="status">Loading the active publication…</p>
      ) : result.error ? (
        <Empty title="The research release could not be read">
          Refresh to retry.
        </Empty>
      ) : !data ? (
        <div className="analysis-empty">
          <Empty title="No approved research release">
            Distributions, comparisons and model evaluations will appear here
            when an approved engine release is published.
          </Empty>
          <Link to="/">Explore the subway network</Link>
        </div>
      ) : (
        <div className="analysis-grid">
          <div className="publication-banner">
            <strong>Active publication</strong>
            <span className="mono">{data.publication.manifest.releaseId}</span>
          </div>
          <section className="analysis-section">
            <h2>Satisfaction distribution</h2>
            <p className="muted">
              Published, non-suppressed stimulus scores on the 0–1 scale.
            </p>
            <Satisfaction data={data.distributions} />
          </section>
          <section className="analysis-section">
            <h2>Compare station groups</h2>
            <p className="muted">
              Comfort and perceived safety use 1–7 scales. Satisfaction uses its
              own 0–1 scale.
            </p>
            <Comparisons
              summaries={data.publication.summaries}
              options={data.comparisonOptions}
            />
          </section>
          <section className="analysis-section">
            <h2>Feelings and environment</h2>
            <StationPicker
              items={data.groupOptions}
              label="Station group"
              value={group?.groupId ?? ""}
              onSelect={setFeelingsGroup}
            />
            <Feelings
              entry={data.feelings.stationGroups.find(
                ({ groupId }) => groupId === group?.groupId,
              )}
            />
          </section>
          <section className="analysis-section">
            <h2>Model results</h2>
            <p className="muted">
              Compare model estimates to observed ratings only for the same
              target and stimulus.
            </p>
            <ModelResults {...data} />
          </section>
          {data.unresolved.length > 0 && (
            <section className="analysis-section">
              <h2>Station mappings under review</h2>
              <p>
                These groups are included in the publication and have no
                verified placement on the map.
              </p>
              <ul>
                {data.unresolved.map((item) => (
                  <li key={item.groupId}>{item.name}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}
