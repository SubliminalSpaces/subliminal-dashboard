// Orient the schematic platform along the closest matching subway route.
export function platformAngles(stations, tracks) {
  const angles = new Map();
  for (const { properties, geometry } of stations) {
    const [longitude, latitude] = geometry.coordinates;
    const scale = Math.cos((latitude * Math.PI) / 180);
    let nearest = Infinity;
    let bearing = 0;
    for (const track of tracks) {
      const route = track.properties.routeId;
      if (
        !properties.services.includes(
          ["SF", "SR", "ST"].includes(route) ? "S" : route,
        )
      )
        continue;
      for (const line of track.geometry.coordinates) {
        for (let index = 1; index < line.length; index++) {
          const a = line[index - 1];
          const b = line[index];
          const x = (a[0] - longitude) * scale;
          const y = a[1] - latitude;
          const dx = (b[0] - a[0]) * scale;
          const dy = b[1] - a[1];
          const length = dx * dx + dy * dy;
          if (!length) continue;
          const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / length));
          const distance = (x + t * dx) ** 2 + (y + t * dy) ** 2;
          if (distance < nearest) {
            nearest = distance;
            bearing = (Math.atan2(-dy, dx) * 180) / Math.PI;
          }
        }
      }
    }
    angles.set(properties.stationId, bearing);
  }
  return angles;
}

// Connect the nearest members of each official station complex, without
// inventing transfer links between unrelated nearby stations.
export function platformTransfers(stations) {
  const complexes = new Map();
  for (const station of stations) {
    const id = station.properties.complexId;
    if (!id) continue;
    if (!complexes.has(id)) complexes.set(id, []);
    complexes.get(id).push(station.geometry.coordinates);
  }
  const features = [];
  for (const [complexId, points] of complexes) {
    const connected = [points[0]];
    const remaining = points.slice(1);
    while (remaining.length) {
      let nearest = Infinity;
      let start;
      let index;
      for (const a of connected) {
        for (const [i, b] of remaining.entries()) {
          const distance = ((a[0] - b[0]) * 0.76) ** 2 + (a[1] - b[1]) ** 2;
          if (distance < nearest) {
            nearest = distance;
            start = a;
            index = i;
          }
        }
      }
      const [end] = remaining.splice(index, 1);
      connected.push(end);
      if (nearest > 0)
        features.push({
          type: "Feature",
          properties: { complexId },
          geometry: { type: "LineString", coordinates: [start, end] },
        });
    }
  }
  return { type: "FeatureCollection", features };
}

// Illustrative footprints centered on the station, not surveyed platform bounds.
export function platformFootprints(stations, angles) {
  const corners = [
    [-60, -9],
    [60, -9],
    [60, 9],
    [-60, 9],
    [-60, -9],
  ];
  return {
    type: "FeatureCollection",
    features: stations.map(({ properties, geometry }) => {
      const [longitude, latitude] = geometry.coordinates;
      const angle = ((angles.get(properties.stationId) ?? 0) * Math.PI) / 180;
      const scale = Math.cos((latitude * Math.PI) / 180);
      const ring = corners.map(([along, across]) => [
        longitude +
          (along * Math.cos(angle) + across * Math.sin(angle)) /
            (111320 * scale),
        latitude +
          (-along * Math.sin(angle) + across * Math.cos(angle)) / 111320,
      ]);
      return {
        type: "Feature",
        properties: { stationId: properties.stationId },
        geometry: { type: "Polygon", coordinates: [ring] },
      };
    }),
  };
}
