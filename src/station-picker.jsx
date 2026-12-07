import { useEffect, useId, useMemo, useRef, useState } from "react";
import { stationSearch } from "./data.js";
import { RouteBadges } from "./ui.jsx";

export default function StationPicker({
  items,
  label = "Station",
  value: selectedValue,
  onSelect,
  disabled,
  loading,
  error,
  name,
  required,
  clearLabel,
}) {
  const id = useId();
  const listId = `${id}-options`;
  const input = useRef(null);
  const [query, setQuery] = useState(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const sorted = useMemo(
    () =>
      [...items].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true }),
      ),
    [items],
  );
  const options = useMemo(() => {
    const filtered = sorted.filter(stationSearch(query ?? ""));
    return clearLabel && !query?.trim()
      ? [{ id: "", name: clearLabel }, ...filtered]
      : filtered;
  }, [sorted, query, clearLabel]);
  const selected = items.find(({ id }) => id === selectedValue);
  const value = query ?? selected?.selectedLabel ?? selected?.name ?? "";
  const selectedId = query === null ? (selected?.id ?? "") : "";
  const expanded = open && !disabled;
  const active = expanded ? options[activeIndex] : undefined;
  const activeId = active && `${listId}-${active.id}`;

  useEffect(() => {
    input.current.setCustomValidity(
      required && value && !selectedId
        ? "Choose a station from the results."
        : "",
    );
  }, [value, selectedId, required]);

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
    onSelect(station.id, input.current);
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
      <label htmlFor={id}>{label}</label>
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
          loading ? "Loading stations…" : "Search by station name or borough"
        }
        required={required}
        disabled={disabled}
        value={value}
        onFocus={(event) => {
          if (query === null) event.currentTarget.select();
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          if (!required) setQuery(null);
          close();
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
      />
      {name && <input type="hidden" name={name} value={selectedId} />}
      <div className="station-picker-popup" hidden={!expanded}>
        <ul id={listId} role="listbox" aria-label="Subway stations">
          {expanded &&
            options.map((station, index) => (
              <li
                key={station.id}
                id={`${listId}-${station.id}`}
                role="option"
                aria-selected={query === null && station.id === selectedId}
                className={index === activeIndex ? "active" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(station)}
              >
                <span className="station-picker-location">
                  <strong>{station.name}</strong>
                  {station.borough && <span>{station.borough}</span>}
                </span>
                {station.services?.length > 0 && (
                  <RouteBadges services={station.services} />
                )}
              </li>
            ))}
        </ul>
        {expanded && !options.length && (
          <p role="status">
            {error
              ? "The station list is unavailable."
              : loading
                ? "Loading stations…"
                : "No matching stations."}
          </p>
        )}
      </div>
    </div>
  );
}
