const streetOrigin = "https://tiles.openfreemap.org";
const streetSource = "reference-streets";
const highwayClasses = ["motorway", "trunk"];
const arterialClasses = ["primary", "secondary"];
const collectorClasses = ["tertiary"];
const neighborhoodClasses = ["minor"];
const serviceClasses = ["service"];

export const streetGlyphs = `${streetOrigin}/fonts/{fontstack}/{range}.pbf`;

const lineLayers = [
  ["reference-service-roads", serviceClasses, 14, [0.35, 0.7, 1.2]],
  ["reference-neighborhood-streets", neighborhoodClasses, 13, [0.6, 1.35, 2.6]],
  ["reference-collectors", collectorClasses, 12, [0.85, 2.4, 6]],
  ["reference-arterials", arterialClasses, 11, [1.1, 4.5, 15]],
  ["reference-highways", highwayClasses, 10.5, [1.55, 7.5, 27]],
];
const labelLayers = [
  [
    "reference-local-street-names",
    [...neighborhoodClasses, ...serviceClasses],
    15,
  ],
  [
    "reference-major-street-names",
    [...highwayClasses, ...arterialClasses, ...collectorClasses],
    12,
  ],
];

const streetFilter = (classes) => [
  "all",
  ["in", ["get", "class"], ["literal", classes]],
  ["!=", ["get", "brunnel"], "tunnel"],
];

export function showMapReference(map, visible) {
  const visibility = visible ? "visible" : "none";
  map.setLayoutProperty("borough-border", "visibility", visibility);
  if (visible && !map.getSource(streetSource)) {
    map.addSource(streetSource, {
      type: "vector",
      url: `${streetOrigin}/planet`,
    });
    for (const [id, classes, minzoom, [thin, middle, thick]] of lineLayers) {
      map.addLayer(
        {
          id,
          type: "line",
          source: streetSource,
          "source-layer": "transportation",
          minzoom,
          filter: streetFilter(classes),
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              minzoom,
              thin,
              15,
              middle,
              17,
              thick,
            ],
          },
        },
        "borough-border",
      );
    }
    for (const [id, classes, minzoom] of labelLayers) {
      map.addLayer(
        {
          id,
          type: "symbol",
          source: streetSource,
          "source-layer": "transportation_name",
          minzoom,
          filter: ["all", streetFilter(classes), ["has", "name"]],
          layout: {
            "symbol-placement": "line",
            "symbol-spacing": 290,
            "text-field": ["get", "name"],
            "text-font": ["Noto Sans Regular"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 12, 9, 17, 11],
            "text-max-angle": 35,
          },
          paint: { "text-halo-width": 1.05 },
        },
        "service-halo",
      );
    }
  }
  if (!map.getSource(streetSource)) return;
  for (const [id] of [...lineLayers, ...labelLayers])
    map.setLayoutProperty(id, "visibility", visibility);
}

export function colorMapReference(map, colors) {
  map.setPaintProperty("borough-border", "line-color", colors.boroughBorder);
  if (!map.getSource(streetSource)) return;
  for (const [id] of lineLayers)
    map.setPaintProperty(id, "line-color", colors.street);
  for (const [id] of labelLayers) {
    map.setPaintProperty(id, "text-color", colors.streetLabel);
    map.setPaintProperty(id, "text-halo-color", colors.land);
  }
}
