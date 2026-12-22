import { useEffect, useMemo, useRef, useState } from "react";
import { Map, Marker, Popup, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { routes, satisfactionColors } from "./data.js";
import {
  platformAngles,
  platformFootprints,
  platformTransfers,
} from "./map-platforms.js";
import {
  colorMapReference,
  showMapReference,
  streetGlyphs,
} from "./map-reference.js";

setWorkerUrl(workerUrl);

const palette = {
  light: {
    water: "#d9e5e8",
    land: "#f5f2e8",
    shore: "#b8cace",
    dots: "#f9f7ed",
    border: "#393e3b",
    routeHalo: "#fbf8ec",
    boroughBorder: "#78877c",
    street: "#b9b7aa",
    streetLabel: "#63685f",
  },
  dark: {
    water: "#25343b",
    land: "#313a38",
    shore: "#526363",
    dots: "#343b38",
    border: "#eeeece",
    routeHalo: "#273532",
    boroughBorder: "#94a496",
    street: "#606c65",
    streetLabel: "#aab3a9",
  },
};
const boroughLabels = [
  ["MANHATTAN", [-73.9819, 40.7753]],
  ["BRONX", [-73.8764, 40.8577]],
  ["QUEENS", [-73.8263, 40.7187]],
  ["BROOKLYN", [-73.944, 40.64]],
  ["STATEN ISLAND", [-74.154, 40.584]],
];
const serviceColor = [
  "match",
  ["get", "routeId"],
  ...Object.entries(routes).flat(),
  ["SF", "SR", "ST"],
  routes.S,
  "#707475",
];
const bounds = [
  [-74.26, 40.505],
  [-73.714, 40.916],
];
const coverageColors = {
  observed: "#176863",
  predicted: "#336798",
  suppressed: "#835326",
  registered: "#785575",
};

function fitNetwork(map) {
  map.fitBounds(bounds, {
    padding: { top: 52, bottom: 42, left: 22, right: 22 },
    duration: 0,
    maxZoom: 11,
  });
}

export default function NetworkMap({
  geography,
  renderedStations,
  borough,
  service,
  metric,
  selected,
  onSelect,
  theme,
  reference,
}) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const currentSelect = useRef(onSelect);
  const initialTheme = useRef(theme);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const angles = useMemo(
    () =>
      geography
        ? platformAngles(geography.stations.features, geography.tracks.features)
        : new globalThis.Map(),
    [geography],
  );
  useEffect(() => {
    currentSelect.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!geography) return;
    let map;
    let cancelled = false;
    const colors = palette[initialTheme.current];
    try {
      map = new Map({
        container: container.current,
        center: [-73.965, 40.72],
        zoom: 10,
        minZoom: 8,
        maxZoom: 17,
        maxBounds: [
          [-74.75, 40.2],
          [-73.1, 41.2],
        ],
        renderWorldCopies: false,
        dragRotate: false,
        touchPitch: false,
        style: {
          version: 8,
          glyphs: streetGlyphs,
          sources: {
            land: { type: "geojson", data: geography.boroughs },
            service: { type: "geojson", data: geography.tracks },
            station: {
              type: "geojson",
              data: geography.stations,
              promoteId: "stationId",
            },
            transfer: {
              type: "geojson",
              data: { type: "FeatureCollection", features: [] },
            },
            platform: {
              type: "geojson",
              data: { type: "FeatureCollection", features: [] },
            },
          },
          layers: [
            {
              id: "water",
              type: "background",
              paint: { "background-color": colors.water },
            },
            {
              id: "land",
              type: "fill",
              source: "land",
              paint: { "fill-color": colors.land },
            },
            {
              id: "shore",
              type: "line",
              source: "land",
              paint: { "line-color": colors.shore, "line-width": 1 },
            },
            {
              id: "borough-border",
              type: "line",
              source: "land",
              layout: { visibility: "none" },
              paint: {
                "line-width": 1.2,
                "line-dasharray": [3, 2],
              },
            },
            {
              id: "platform",
              type: "fill",
              source: "platform",
              minzoom: 15,
              paint: {
                "fill-color": colors.shore,
                "fill-opacity": 0.75,
                "fill-outline-color": colors.border,
              },
            },
            {
              id: "service-halo",
              type: "line",
              source: "service",
              layout: { "line-cap": "round", "line-join": "round" },
              paint: {
                "line-color": colors.routeHalo,
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  9,
                  3.2,
                  14,
                  6.8,
                ],
              },
            },
            {
              id: "service",
              type: "line",
              source: "service",
              layout: { "line-cap": "round", "line-join": "round" },
              paint: {
                "line-color": serviceColor,
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  9,
                  1.75,
                  14,
                  4.4,
                ],
                "line-opacity": 0.9,
              },
            },
            {
              id: "transfer-outline",
              type: "line",
              source: "transfer",
              minzoom: 12,
              layout: { "line-cap": "round", "line-join": "round" },
              paint: {
                "line-color": colors.border,
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  12,
                  4.2,
                  17,
                  6.2,
                ],
              },
            },
            {
              id: "transfer",
              type: "line",
              source: "transfer",
              minzoom: 12,
              layout: { "line-cap": "round", "line-join": "round" },
              paint: {
                "line-color": colors.dots,
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  12,
                  2.4,
                  17,
                  4,
                ],
              },
            },
            {
              id: "station",
              type: "circle",
              source: "station",
              paint: {
                "circle-radius": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  8,
                  1.8,
                  10,
                  3.1,
                  13,
                  5,
                  16,
                  8,
                ],
                "circle-color": colors.dots,
                "circle-stroke-color": colors.border,
                "circle-stroke-width": 0.8,
              },
            },
            {
              id: "selected",
              type: "circle",
              source: "station",
              filter: ["==", ["get", "stationId"], ""],
              paint: {
                "circle-radius": 9,
                "circle-color": "#bb582e",
                "circle-stroke-width": 2,
                "circle-stroke-color": "#fff8e9",
              },
            },
          ],
        },
        attributionControl: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    mapRef.current = map;
    const observer = new globalThis.ResizeObserver(() => {
      if (!cancelled && mapRef.current === map) map.resize();
    });
    observer.observe(container.current);
    map
      .getCanvas()
      .setAttribute(
        "aria-label",
        "Interactive map of New York City subway stations",
      );
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 13,
      className: "station-tooltip",
    });
    const markers = boroughLabels.map(([name, coordinates]) => {
      const label = globalThis.document.createElement("span");
      label.className = "borough-label";
      label.textContent = name;
      label.setAttribute("aria-hidden", "true");
      return new Marker({ element: label }).setLngLat(coordinates).addTo(map);
    });
    const nearest = (point) => {
      const nearby = map.queryRenderedFeatures(
        [
          [point.x - 9, point.y - 9],
          [point.x + 9, point.y + 9],
        ],
        { layers: ["station", "selected"] },
      );
      return nearby.reduce((best, feature) => {
        const screen = map.project(feature.geometry.coordinates);
        const distance = (screen.x - point.x) ** 2 + (screen.y - point.y) ** 2;
        return !best || distance < best.distance ? { feature, distance } : best;
      }, null)?.feature;
    };
    map.once("load", () => {
      if (cancelled) return;
      fitNetwork(map);
      setLoaded(true);
      map.on("click", (event) => {
        const point = nearest(event.point);
        if (point) {
          popup.remove();
          currentSelect.current(point.properties.stationId);
        }
      });
      map.on("mousemove", (event) => {
        const point = nearest(event.point);
        map.getCanvas().style.cursor = point ? "pointer" : "";
        if (!point) {
          popup.remove();
          return;
        }
        const contents = globalThis.document.createElement("div");
        const title = globalThis.document.createElement("strong");
        title.textContent = point.properties.name;
        const detail = globalThis.document.createElement("small");
        detail.textContent = `${point.properties.borough} · ${geography.stations.features.find(({ properties }) => properties.stationId === point.properties.stationId)?.properties.services.join(" · ") ?? ""}`;
        contents.append(title, detail);
        popup
          .setLngLat(point.geometry.coordinates)
          .setDOMContent(contents)
          .addTo(map);
      });
      map.getCanvas().addEventListener("mouseleave", () => popup.remove());
    });
    map.on("error", (event) => {
      if (
        !map.loaded() &&
        !cancelled &&
        /webgl/i.test(event.error?.message ?? "")
      )
        setFailed(true);
    });
    return () => {
      cancelled = true;
      observer.disconnect();
      popup.remove();
      for (const marker of markers) marker.remove();
      map.remove();
      mapRef.current = null;
      setLoaded(false);
    };
  }, [geography]);

  useEffect(() => {
    if (!loaded) return;
    const map = mapRef.current;
    showMapReference(map, reference);
    colorMapReference(map, palette[theme]);
  }, [loaded, reference, theme]);

  useEffect(() => {
    if (!loaded) return;
    const map = mapRef.current;
    const colors = palette[theme];
    map.setPaintProperty("water", "background-color", colors.water);
    map.setPaintProperty("land", "fill-color", colors.land);
    map.setPaintProperty("shore", "line-color", colors.shore);
    map.setPaintProperty("service-halo", "line-color", colors.routeHalo);
    map.setPaintProperty("station", "circle-stroke-color", colors.border);
    map.setPaintProperty("platform", "fill-color", colors.shore);
    map.setPaintProperty("platform", "fill-outline-color", colors.border);
    map.setPaintProperty("transfer-outline", "line-color", colors.border);
    map.setPaintProperty("transfer", "line-color", colors.dots);
    const stationColor =
      metric === "coverage"
        ? [
            "match",
            ["get", "research"],
            ...Object.entries(coverageColors).flat(),
            colors.dots,
          ]
        : metric === "predictions"
          ? [
              "case",
              ["==", ["get", "approvedPrediction"], true],
              coverageColors.predicted,
              colors.dots,
            ]
          : metric !== "network"
            ? [
                "case",
                ["has", "reading"],
                [
                  "step",
                  ["number", ["get", "reading"], 0],
                  satisfactionColors[0],
                  0.2,
                  satisfactionColors[1],
                  0.4,
                  satisfactionColors[2],
                  0.6,
                  satisfactionColors[3],
                  0.8,
                  satisfactionColors[4],
                ],
                colors.dots,
              ]
            : colors.dots;
    map.setPaintProperty("station", "circle-color", stationColor);
  }, [loaded, metric, theme]);

  useEffect(() => {
    if (!loaded) return;
    const map = mapRef.current;
    map.getSource("station").setData({
      type: "FeatureCollection",
      features: renderedStations,
    });
    map
      .getSource("platform")
      .setData(platformFootprints(renderedStations, angles));
    map.getSource("transfer").setData(platformTransfers(renderedStations));
    const routeFilter = service
      ? [
          "in",
          ["get", "routeId"],
          ["literal", service === "S" ? ["SF", "SR", "ST"] : [service]],
        ]
      : null;
    map.setFilter("service", routeFilter);
    map.setFilter("service-halo", routeFilter);
    map.setPaintProperty(
      "service",
      "line-opacity",
      metric === "network" ? 0.9 : 0.44,
    );
  }, [loaded, service, borough, metric, renderedStations, angles]);

  useEffect(() => {
    if (!loaded) return;
    const map = mapRef.current;
    map.setFilter("selected", [
      "==",
      ["get", "stationId"],
      selected?.properties.stationId ?? "",
    ]);
    if (selected) {
      const reduce = globalThis.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      map.easeTo({
        center: selected.geometry.coordinates,
        offset: [
          0,
          globalThis.matchMedia("(max-width: 620px)").matches
            ? -Math.round(map.getContainer().clientHeight * 0.18)
            : 0,
        ],
        zoom: Math.max(map.getZoom(), 12),
        duration: reduce ? 0 : 480,
      });
    }
  }, [loaded, selected]);

  return (
    <>
      <div
        className={reference ? "map-canvas has-reference" : "map-canvas"}
        ref={container}
      />
      {failed && (
        <div className="map-message" role="status">
          <strong>Map rendering is unavailable.</strong>
          <span>Explore the full network using the station list.</span>
        </div>
      )}
      {!loaded && !failed && (
        <div className="map-message" role="status">
          Loading subway map…
        </div>
      )}
      {loaded && (
        <div className="zoom-controls" aria-label="Map navigation">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => mapRef.current.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => mapRef.current.zoomOut()}
          >
            −
          </button>
          <button
            type="button"
            className="map-reset"
            aria-label="Reset map view"
            title="Reset map view"
            onClick={() => fitNetwork(mapRef.current)}
          >
            ↺
          </button>
        </div>
      )}
    </>
  );
}
