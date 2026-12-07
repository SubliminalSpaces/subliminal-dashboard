import { useEffect, useId, useMemo, useRef, useState } from "react";
import { filterStations } from "./data.js";
import { RouteBadges } from "./ui.jsx";

export default function StationPicker({
  stations,
  stationId,
  onSelect,
  disabled,
}) {
  const id = useId();
  const listId = `${id}-options`;
  const input = useRef(null);
  const [query, setQuery] = useState(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const features = useMemo(
    () =>
      [...(stations.value?.features ?? [])].sort((a, b) =>
        a.properties.name.localeCompare(b.properties.name, undefined, {
          numeric: true,
        }),
      ),
    [stations.value],
  );
  const options = useMemo(
    () => filterStations(features, query ?? "", "", ""),
    [features, query],
  );
  const selected = features.find(
    ({ properties }) => properties.stationId === stationId,
  )?.properties;
  const value = query ?? selected?.name ?? "";
  const selectedId = query === null ? (selected?.stationId ?? "") : "";
  const expanded = open && !disabled;
  const active = expanded ? options[activeIndex]?.properties : undefined;
  const activeId = active && `${listId}-${active.stationId}`;

  useEffect(() => {
    input.current.setCustomValidity(
      value && !selectedId ? "Choose a station from the results." : "",
    );
  }, [value, selectedId]);

  useEffect(() => {
    if (activeId)
      input.current.ownerDocument
        .getElementById(activeId)
        ?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function choose(station) {
    onSelect(station.stationId);
    setQuery(null);
    close();
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        setOpen(true);
        if (!options.length) return;
        setActiveIndex((index) => {
          if (event.key === "ArrowDown")
            return Math.min(index + 1, options.length - 1);
          return index < 0 ? options.length - 1 : Math.max(index - 1, 0);
        });
        break;
      case "Enter":
        if (!expanded) return;
        event.preventDefault();
        if (active) choose(active);
        break;
      case "Escape":
        if (!expanded) return;
        event.preventDefault();
        setQuery(null);
        close();
        break;
    }
  }

  return (
    <div className="station-picker">
      <label htmlFor={id}>Station</label>
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={activeId}
        autoComplete="off"
        placeholder={
          stations.loading
            ? "Loading stations…"
            : "Search by station name or borough"
        }
        required
        disabled={disabled}
        value={value}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
      />
      <input type="hidden" name="stationId" value={selectedId} />
      <div className="station-picker-popup" hidden={!expanded}>
        <ul id={listId} role="listbox" aria-label="Subway stations">
          {expanded &&
            options.map(({ properties: station }, index) => (
              <li
                key={station.stationId}
                id={`${listId}-${station.stationId}`}
                role="option"
                aria-selected={station.stationId === selectedId}
                className={index === activeIndex ? "active" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(station)}
              >
                <span className="station-picker-location">
                  <strong>{station.name}</strong>
                  <span>{station.borough}</span>
                </span>
                <RouteBadges services={station.services} />
              </li>
            ))}
        </ul>
        {expanded && !options.length && (
          <p role="status">
            {stations.error
              ? "The station list is unavailable."
              : stations.loading
                ? "Loading stations…"
                : "No matching stations."}
          </p>
        )}
      </div>
    </div>
  );
}
