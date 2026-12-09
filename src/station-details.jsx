import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { coverageStatus, score, stationOptions } from "./data.js";
import { Feelings, metricLabels, ScoreGrid } from "./findings.jsx";
import StationPicker from "./station-picker.jsx";
import { stimulusMedia } from "./stimulus-media.js";
import { Empty, RouteBadges, useResource } from "./ui.jsx";

const warnings = {
  NO_OBSERVATIONS: "No eligible observations were recorded.",
  SMALL_RAW_CELL:
    "Human-response scores were suppressed because the participant count was too small.",
  SMALL_DERIVED_CELL:
    "Derived scores were suppressed because the participant count was too small.",
  INCOMPLETE_DERIVED_SCORES: "Some derived scores were unavailable.",
  INCOMPLETE_VERIFIED_MEDIA:
    "Some stimuli lack verified media approved for display.",
};

function Media({ items }) {
  const dialog = useRef(null);
  const [openImage, setOpenImage] = useState(null);
  useEffect(() => {
    if (openImage && dialog.current && !dialog.current.open)
      dialog.current.showModal();
  }, [openImage]);
  if (!items.length)
    return <Empty title="No stimuli are listed for this group" />;
  return (
    <>
      {items.some(({ displayMedia }) => displayMedia.correctedGroup) && (
        <p className="muted">
          The researcher identified the Canal Street photographs below as N/Q
          platform images. Published scores retain the original release
          grouping.
        </p>
      )}
      <ul className="media-list">
        {items.map((item) => {
          const { thumbnail, image, audio, provisionalAudio } =
            item.displayMedia;
          const title =
            item.logicalLabel ??
            (provisionalAudio ? "Station recording" : `Stimulus ${item.id}`);
          return (
            <li key={item.id}>
              <div className="media-caption">
                <strong>{title}</strong>
                <small>
                  {provisionalAudio
                    ? "Audio · stimulus match provisional"
                    : `#${item.id} · ${item.modality}`}
                </small>
              </div>
              {thumbnail && image ? (
                <button
                  type="button"
                  className="image-button"
                  onClick={() => setOpenImage({ image, title })}
                >
                  <img
                    loading="lazy"
                    decoding="async"
                    src={thumbnail}
                    alt={title}
                  />
                  <span>View photograph</span>
                </button>
              ) : audio ? (
                <audio controls preload="none" aria-label={title} src={audio}>
                  Audio playback is unavailable in this browser.
                </audio>
              ) : (
                <p className="muted">
                  Public media is unavailable for this stimulus.
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <dialog
        ref={dialog}
        className="lightbox"
        aria-label={openImage?.title}
        onClose={() => setOpenImage(null)}
      >
        <form method="dialog">
          <button className="button secondary" type="submit">
            Close photograph
          </button>
        </form>
        {openImage && <img src={openImage.image} alt={openImage.title} />}
      </dialog>
    </>
  );
}

function GroupDetail({ group, summary, publication, statusText }) {
  const [view, setView] = useState("observed");
  const load = useCallback(async () => {
    if (view === "observed") return null;
    if (view === "media")
      return (await publication.json("stimuli.json")).stimuli
        .map((item) => ({
          ...item,
          displayMedia: stimulusMedia(publication, item),
        }))
        .filter((item) => item.displayMedia.groupId === group.groupId);
    if (view === "feelings")
      return (
        await publication.json("analytics/feelings.json")
      ).stationGroups.find((entry) => entry.groupId === group.groupId);
    const [stimuli, observations, predictions, models] = await Promise.all([
      publication.json("stimuli.json"),
      publication.json("observed-scores.json"),
      publication.json("predictions.json"),
      publication.json("model-metadata.json"),
    ]);
    const keys = new Set(
      stimuli.stimuli
        .filter((item) => item.groupId === group.groupId)
        .map((item) => item.id),
    );
    const byModel = new Map(
      models.approvedModels.map((model) => [model.id, model]),
    );
    const byStimulus = new Map(
      observations.scores.map((row) => [row.stimulusId, row]),
    );
    return predictions.predictions
      .filter((item) => keys.has(item.stimulusId) && byModel.has(item.modelId))
      .map((item) => {
        const model = byModel.get(item.modelId);
        return {
          ...item,
          model,
          observed: byStimulus.get(item.stimulusId)?.[model.target],
        };
      });
  }, [group.groupId, publication, view]);
  return (
    <section className="station-research">
      <div className="group-heading">
        <span className="status-label">
          <i
            className={`legend-station ${summary ? coverageStatus([summary]) : "registered"}`}
          />
          {summary
            ? statusText[coverageStatus([summary])]
            : statusText.registered}
        </span>
        <h3>{group.name}</h3>
        <p>
          Research group <span className="mono">{group.groupId}</span>
        </p>
      </div>
      <div className="section-switch" aria-label="Station research sections">
        {[
          ["observed", "Observations"],
          ["media", "Stimuli"],
          ["feelings", "Feelings"],
          ["models", "Models"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={view === value}
            onClick={() => setView(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "observed" ? (
        <>
          {summary ? (
            <>
              <dl className="metrics compact">
                <div>
                  <dt>Registered stimuli</dt>
                  <dd>{summary.registeredStimulusCount}</dd>
                </div>
                <div>
                  <dt>Participants</dt>
                  <dd>{summary.participantCount}</dd>
                </div>
                <div>
                  <dt>Exposures</dt>
                  <dd>{summary.exposureCount}</dd>
                </div>
              </dl>
              <h4>Observed ratings</h4>
              <ScoreGrid row={summary} />
              <p className="muted">
                Ratings pool eligible exposures. A dash indicates an unavailable
                or suppressed value.
              </p>
              {summary.warnings.length > 0 && (
                <ul className="limitations">
                  {summary.warnings.map((warning) => (
                    <li key={warning}>{warnings[warning]}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <Empty title="No published group summary" />
          )}
        </>
      ) : (
        <LazyFinding key={view} view={view} load={load} />
      )}
    </section>
  );
}

function LazyFinding({ view, load }) {
  const result = useResource(load);
  if (result.loading) return <p role="status">Loading research…</p>;
  if (result.error)
    return <Empty title="This research artifact could not be loaded" />;
  if (view === "media") return <Media items={result.value} />;
  if (view === "feelings") return <Feelings entry={result.value} />;
  if (!result.value.length)
    return <Empty title="No approved model results for this group" />;
  return (
    <div className="table-wrap">
      <table>
        <caption>
          Observed and predicted values for the same stimulus and metric
        </caption>
        <thead>
          <tr>
            <th>Stimulus / model</th>
            <th>Observed</th>
            <th>Predicted</th>
          </tr>
        </thead>
        <tbody>
          {result.value.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                #{row.stimulusId} · {metricLabels[row.model.target]}
                <small>
                  {row.model.id} · {row.model.modelType}
                  <br />
                  Training data {row.model.datasetVersion}
                </small>
              </th>
              <td>{score(row.observed)}</td>
              <td>{score(row.values[row.model.target])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function StationDetails({
  station,
  complexStations,
  groups,
  summaryIndex,
  publication,
  onClose,
  onSelect,
  statusText,
}) {
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [station.stationId]);
  return (
    <aside
      className="station-panel"
      aria-labelledby="station-title"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.target.closest("dialog")
        )
          onClose();
      }}
    >
      <div className="station-panel-top">
        <div>
          <p className="eyebrow">{station.borough} · Station profile</p>
          <h2 id="station-title" ref={heading} tabIndex={-1}>
            {station.name}
          </h2>
        </div>
        <button
          type="button"
          className="close-button"
          aria-label="Close station details"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <RouteBadges services={station.services} />
      <dl className="station-metadata">
        <div>
          <dt>MTA station</dt>
          <dd>{station.stationId}</dd>
        </div>
        <div>
          <dt>Complex</dt>
          <dd>{station.complexId}</dd>
        </div>
        <div>
          <dt>MTA line</dt>
          <dd>{station.line}</dd>
        </div>
        <div>
          <dt>Accessibility</dt>
          <dd>
            {["See MTA", "Accessible", "Partially accessible"][
              station.accessibility
            ] ?? "See MTA"}
          </dd>
        </div>
      </dl>
      {complexStations.length > 1 && (
        <div className="complex-stations">
          <StationPicker
            items={stationOptions(complexStations)}
            label={`Stations in ${station.complexName} complex`}
            value={station.stationId}
            onSelect={onSelect}
            browseOnFocus
          />
        </div>
      )}
      {publication.loading ? (
        <p role="status">Checking research release…</p>
      ) : publication.error ? (
        <Empty title="Research release unavailable">
          The subway station data remains available.
        </Empty>
      ) : !publication.value ? (
        <Empty title="No approved research release">
          Station observations, stimuli and model results will appear after an
          approved release is imported.
        </Empty>
      ) : !groups.length ? (
        <Empty title="No published research at this station">
          You can explore other services in the complex or browse the research
          coverage layer.
        </Empty>
      ) : (
        groups.map((group) => (
          <GroupDetail
            key={group.groupId}
            group={group}
            summary={summaryIndex.get(group.groupId)}
            publication={publication.value}
            statusText={statusText}
          />
        ))
      )}
      <Link
        className="station-contribute"
        to={`/contribute?station=${station.stationId}`}
      >
        Contribute a photograph for this station{" "}
        <span aria-hidden="true">↗</span>
      </Link>
    </aside>
  );
}
