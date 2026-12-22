import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  boroughOrder,
  coverageStatus,
  filterStations,
  getGeography,
  getPublication,
  matchResearch,
  routeOrder,
  satisfactionColors,
} from "./data.js";
import NetworkMap from "./map.jsx";
import { Empty, RouteBadge, RouteBadges, useResource } from "./ui.jsx";

const Details = lazy(() => import("./station-details.jsx"));
const modes = [
  ["network", "Network"],
  ["satisfaction", "Satisfaction"],
  ["coverage", "Research coverage"],
];
const mapMeasures = {
  satisfaction: { label: "Observed satisfaction", low: 0, high: 1 },
  comfort: { label: "Observed comfort", low: 1, high: 7 },
  safety: { label: "Observed perceived safety", low: 1, high: 7 },
  phase1Stress: { label: "Phase I stress proxy", low: 0, high: 1 },
  sis: { label: "Subliminal Impact Score", low: null, high: null },
};
const statusText = {
  observed: "Published observations",
  suppressed: "Scores suppressed",
  predicted: "Predictions available",
  registered: "Stimuli registered",
  unobserved: "No published observations",
};
const emptyFeatures = [];
const collator = new Intl.Collator("en", { numeric: true });

function Legend({ metric, measure, publication }) {
  return (
    <aside className="map-legend" aria-label="Map legend">
      <strong>
        {measure?.label ??
          (metric === "coverage"
            ? "Research coverage"
            : metric === "predictions"
              ? "Approved model coverage"
              : "Map key")}
      </strong>
      {measure ? (
        <>
          <div className="color-scale">
            {satisfactionColors.map((color) => (
              <i key={color} style={{ background: color }} />
            ))}
          </div>
          {measure.low === null ? (
            <p className="legend-note">No published standardized range</p>
          ) : (
            <div className="legend-range">
              <span>{measure.low} · Lower</span>
              <span>{measure.high} · Higher</span>
            </div>
          )}
          <div className="legend-item">
            <i className="legend-station" />
            Unavailable or suppressed
          </div>
        </>
      ) : metric === "coverage" ? (
        <>
          {Object.entries(statusText).map(([status, label]) => (
            <div className="legend-item" key={status}>
              <i className={`legend-station ${status}`} />
              {label}
            </div>
          ))}
        </>
      ) : metric === "predictions" ? (
        <>
          <div className="legend-item">
            <i className="legend-station predicted" />
            Approved stimulus predictions
          </div>
          <div className="legend-item">
            <i className="legend-station" />
            No approved predictions
          </div>
        </>
      ) : (
        <>
          <div className="legend-item">
            <i className="legend-track" />
            Subway service
          </div>
          <div className="legend-item">
            <i className="legend-station" />
            Station location
          </div>
          <div className="legend-item">
            <i className="legend-station platform" />
            Approximate platform
          </div>
          <div className="legend-item">
            <i className="legend-transfer" />
            Station complex transfer
          </div>
          <div className="legend-item">
            <i className="legend-station selected" />
            Selected station
          </div>
        </>
      )}
      {!publication && metric !== "network" && (
        <p className="legend-note">No approved release is available.</p>
      )}
    </aside>
  );
}

export default function Explore({ theme }) {
  const geography = useResource(getGeography);
  const publication = useResource(getPublication);
  const [search, setSearch] = useState("");
  const [service, setService] = useState("");
  const [borough, setBorough] = useState("");
  const [metric, setMetric] = useState("network");
  const [reference, setReference] = useState(false);
  const [stationId, setStationId] = useState("");
  const [showDirectory, setShowDirectory] = useState(false);
  const returnFocus = useRef(null);
  const directoryToggle = useRef(null);
  const features = geography.value?.stations.features ?? emptyFeatures;
  const stations = useMemo(
    () =>
      [...features].sort((a, b) =>
        collator.compare(a.properties.name, b.properties.name),
      ),
    [features],
  );
  const matches = useMemo(
    () => matchResearch(publication.value?.groups ?? [], stations),
    [publication.value, stations],
  );
  const summaryIndex = useMemo(
    () =>
      new Map(
        (publication.value?.summaries ?? []).map((row) => [row.groupId, row]),
      ),
    [publication.value],
  );
  const measure = useMemo(() => {
    if (metric !== "sis") return mapMeasures[metric];
    const values = [...summaryIndex.values()]
      .map((row) => row.sis)
      .filter(Number.isFinite);
    return values.length
      ? {
          ...mapMeasures.sis,
          low: Math.min(...values),
          high: Math.max(...values),
        }
      : mapMeasures.sis;
  }, [metric, summaryIndex]);
  const hasPredictions = publication.value?.summaries.some(
    (row) => row.hasApprovedPredictions,
  );
  const selected = stations.find(
    ({ properties }) => properties.stationId === stationId,
  );
  const results = useMemo(
    () => filterStations(stations, search, borough, service),
    [stations, search, borough, service],
  );
  const renderPoints = useMemo(
    () =>
      filterStations(stations, "", borough, service).map((station) => {
        const groups = matches.mapped.get(station.properties.stationId) ?? [];
        const rows = groups
          .map((group) => summaryIndex.get(group.groupId))
          .filter(Boolean);
        const value = rows.length === 1 ? rows[0][metric] : null;
        const reading =
          measure && Number.isFinite(value) && measure.low !== null
            ? measure.low === measure.high
              ? 0.5
              : Math.max(
                  0,
                  Math.min(
                    1,
                    (value - measure.low) / (measure.high - measure.low),
                  ),
                )
            : null;
        return {
          ...station,
          properties: {
            ...station.properties,
            research:
              groups.length && !rows.length
                ? "registered"
                : coverageStatus(rows),
            approvedPrediction: rows.some((row) => row.hasApprovedPredictions),
            ...(reading !== null ? { reading } : {}),
          },
        };
      }),
    [stations, borough, service, matches, summaryIndex, metric, measure],
  );

  function selectStation(id, trigger) {
    if (trigger) returnFocus.current = trigger;
    setStationId(id);
    setShowDirectory(false);
  }

  function closeStation() {
    setStationId("");
    globalThis.requestAnimationFrame(() => {
      const target = returnFocus.current;
      if (target?.getClientRects().length) target.focus();
      else if (directoryToggle.current?.getClientRects().length)
        directoryToggle.current.focus();
      else globalThis.document.querySelector("#station-search")?.focus();
    });
  }

  const complexStations = selected
    ? stations.filter(
        ({ properties }) =>
          properties.complexId === selected.properties.complexId,
      )
    : [];

  return (
    <main className="atlas" id="main-content">
      <div className="mobile-directory-bar">
        <div>
          <p className="eyebrow">New York City subway</p>
          <h1>Explore the atlas</h1>
        </div>
        <button
          ref={directoryToggle}
          type="button"
          className="button secondary"
          aria-expanded={showDirectory}
          aria-controls="station-directory"
          onClick={() => setShowDirectory(!showDirectory)}
        >
          {showDirectory ? "Show map" : "Find a station"}
        </button>
      </div>
      <aside
        className={`directory ${showDirectory ? "directory-open" : ""}`}
        id="station-directory"
        aria-labelledby="directory-title"
      >
        <div className="directory-intro">
          <p className="eyebrow">
            <span className="signal" /> New York City subway
          </p>
          <h1 id="directory-title">Explore the atlas</h1>
          <p>
            Find a station and explore how subway environments are experienced.
          </p>
        </div>
        <div className="directory-controls">
          <label htmlFor="station-search">Find a station</label>
          <div className="search-field">
            <span className="search-icon" aria-hidden="true" />
            <input
              id="station-search"
              type="search"
              placeholder="Search stations, e.g. Canal St"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && results.length)
                  selectStation(
                    results[0].properties.stationId,
                    event.currentTarget,
                  );
              }}
            />
          </div>
          <div className="line-filter-heading">
            <span>Filter by service</span>
            {service && (
              <button
                type="button"
                className="quiet-button"
                onClick={() => setService("")}
              >
                Clear service
              </button>
            )}
          </div>
          <div className="service-filters" aria-label="Subway service filters">
            {routeOrder.map((route) => (
              <button
                type="button"
                key={route}
                aria-pressed={service === route}
                aria-label={
                  route === "SIR" ? "Staten Island Railway" : `${route} service`
                }
                title={
                  route === "SIR" ? "Staten Island Railway" : `${route} service`
                }
                onClick={() => setService(service === route ? "" : route)}
              >
                <RouteBadge service={route} />
              </button>
            ))}
          </div>
          <label className="borough-select">
            <span>Borough</span>
            <select
              value={borough}
              onChange={(event) => setBorough(event.target.value)}
            >
              <option value="">All boroughs</option>
              {boroughOrder.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="directory-count">
          <strong>Stations</strong>
          <span role="status">
            {geography.loading
              ? "Loading…"
              : `${results.length} ${results.length === 1 ? "result" : "results"}`}
          </span>
        </div>
        {geography.error ? (
          <Empty title="Station data is unavailable">
            Refresh the page to try again.
          </Empty>
        ) : !geography.loading && !results.length ? (
          <Empty title="No matching stations">
            Try a different station name or clear a filter.
          </Empty>
        ) : (
          <ul className="station-list" aria-label="Searchable station results">
            {results.map(({ properties: station }) => (
              <li key={station.stationId}>
                <button
                  type="button"
                  className="station-row"
                  aria-pressed={stationId === station.stationId}
                  onClick={(event) =>
                    selectStation(station.stationId, event.currentTarget)
                  }
                >
                  <span className="station-row-name">
                    <strong>{station.name}</strong>
                    <small>
                      {station.borough} · {station.line}
                    </small>
                  </span>
                  <RouteBadges services={station.services} />
                  <span className="row-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <footer className="directory-footer">
          <span className="signal" />
          {publication.value
            ? `Publication ${publication.value.manifest.releaseId}`
            : publication.error
              ? "Research release unavailable"
              : publication.loading
                ? "Checking for a research release…"
                : "No approved research release"}
        </footer>
      </aside>
      <section className="map-section" aria-label="Subway map">
        {geography.error ? (
          <div className="map-message" role="alert">
            The subway geography could not be loaded.
          </div>
        ) : (
          <NetworkMap
            geography={geography.value}
            renderedStations={renderPoints}
            borough={borough}
            service={service}
            metric={metric}
            selected={selected}
            onSelect={selectStation}
            theme={theme}
            reference={reference}
          />
        )}
        <div
          className="map-toolbar"
          role="group"
          aria-label="Map visualization"
        >
          {modes.map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={metric === value}
              onClick={() => setMetric(value)}
            >
              {label}
            </button>
          ))}
          <select
            className="more-metrics"
            aria-label="More map measures"
            value={modes.some(([id]) => id === metric) ? "" : metric}
            onChange={(event) => {
              if (event.target.value) setMetric(event.target.value);
            }}
          >
            <option value="" disabled>
              More measures
            </option>
            <option value="comfort">Observed comfort</option>
            <option value="safety">Perceived safety</option>
            <option value="phase1Stress">Phase I stress</option>
            <option value="sis">SIS</option>
            {hasPredictions && (
              <option value="predictions">Model predictions</option>
            )}
          </select>
        </div>
        <Legend
          metric={metric}
          measure={measure}
          publication={publication.value}
        />
        <div className="map-corner">
          <button
            type="button"
            className="map-reference-toggle"
            aria-label="Streets & boroughs"
            aria-pressed={reference}
            title="Streets & boroughs"
            disabled={!geography.value}
            onClick={() => setReference((visible) => !visible)}
          >
            <span className="map-reference-icon" aria-hidden="true" />
          </button>
          <div className="map-credit">
            <Link to="/about">Map data: MTA · NYC DCP</Link>
            {reference && (
              <span>
                <a href="https://openfreemap.org/">OpenFreeMap</a> ·{" "}
                <a href="https://openmaptiles.org/">© OpenMapTiles</a> ·{" "}
                <a href="https://www.openstreetmap.org/copyright">
                  Data from OpenStreetMap
                </a>
              </span>
            )}
          </div>
        </div>
      </section>
      {selected && (
        <Suspense
          fallback={
            <div className="station-panel">
              <p role="status">Loading station…</p>
            </div>
          }
        >
          <Details
            station={selected.properties}
            complexStations={complexStations}
            groups={matches.mapped.get(stationId) ?? []}
            summaryIndex={summaryIndex}
            publication={publication}
            onClose={closeStation}
            onSelect={selectStation}
            statusText={statusText}
          />
        </Suspense>
      )}
    </main>
  );
}
