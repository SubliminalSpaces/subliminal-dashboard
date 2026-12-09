import { useEffect, useId, useMemo, useRef, useState } from "react";
import { stationSearch } from "./data.js";
import { RouteBadges } from "./ui.jsx";

const minimumSearchLength = 3;

function StationRow({ station }) {
  return (
    <>
      <span className="station-picker-location">
        <strong>{station.name}</strong>
        {station.borough && <span>{station.borough}</span>}
      </span>
      {station.services?.length > 0 && (
        <RouteBadges services={station.services} />
      )}
    </>
  );
}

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
  browseOnFocus = false,
}) {
  const id = useId();
  const listId = `${id}-options`;
  const hintId = `${id}-hint`;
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
  const canSearch =
    (query?.replace(/[^a-z0-9]/gi, "").length ?? 0) >= minimumSearchLength;
  const options = useMemo(
    () =>
      canSearch
        ? sorted.filter(stationSearch(query))
        : browseOnFocus && !query?.trim()
          ? sorted
          : [],
    [sorted, query, canSearch, browseOnFocus],
  );
  const selected =
    query === null ? items.find(({ id }) => id === selectedValue) : undefined;
  const value = selected
    ? [selected.name, selected.borough, selected.services?.join(", ")]
        .filter(Boolean)
        .join(" · ")
    : (query ?? "");
  const canExpand = canSearch || (browseOnFocus && !query?.trim());
  const expanded = open && !disabled && canExpand;
  const showHint = open && !disabled && query !== null && !canExpand;
  const active = expanded ? options[activeIndex] : undefined;
  const activeId = active && `${listId}-${active.id}`;

  useEffect(() => {
    input.current.setCustomValidity(
      required && value && !selected
        ? "Choose a station from the results."
        : "",
    );
  }, [value, selected, required]);

  useEffect(() => {
    const field = input.current;
    if (selected && field === field.ownerDocument.activeElement) field.select();
  }, [selected]);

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

  function choose(stationId) {
    onSelect(stationId, input.current);
    setQuery(null);
    close();
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        if (!canExpand) return;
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
        if (active) choose(active.id);
        break;
      case "Escape":
        if (!expanded && !showHint) return;
        event.preventDefault();
        setQuery(null);
        close();
        break;
    }
  }

  return (
    <div className="station-picker">
      <label htmlFor={id}>{label}</label>
      <div
        className={`station-picker-control${browseOnFocus ? " has-dropdown-toggle" : ""}`}
      >
        <div className="station-picker-field">
          <input
            ref={input}
            id={id}
            className={selected ? "has-selection" : undefined}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-describedby={showHint ? hintId : undefined}
            autoComplete="off"
            placeholder={
              loading
                ? "Loading stations…"
                : `Type ${minimumSearchLength} characters to search`
            }
            required={required}
            disabled={disabled}
            value={value}
            onFocus={(event) => {
              if (selected) event.currentTarget.select();
              setOpen(true);
            }}
            onClick={(event) => {
              if (selected) event.currentTarget.select();
              setOpen(true);
            }}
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
          {selected && (
            <div
              className="station-picker-row station-picker-selection"
              aria-hidden="true"
            >
              <StationRow station={selected} />
            </div>
          )}
        </div>
        {browseOnFocus && (
          <button
            type="button"
            className="station-picker-toggle"
            aria-label={expanded ? "Hide platforms" : "Show platforms"}
            aria-expanded={expanded}
            aria-controls={listId}
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              input.current.focus();
              setQuery(null);
              if (expanded) close();
              else setOpen(true);
            }}
          >
            <span aria-hidden="true" />
          </button>
        )}
        {clearLabel && selectedValue && (
          <button
            type="button"
            className="station-picker-clear"
            aria-label={clearLabel}
            title={clearLabel}
            disabled={disabled}
            onClick={() => {
              choose("");
              input.current.focus();
            }}
          >
            ×
          </button>
        )}
      </div>
      {showHint && (
        <p id={hintId} className="station-picker-hint" role="status">
          Type at least {minimumSearchLength} letters or numbers to search.
        </p>
      )}
      {name && <input type="hidden" name={name} value={selected?.id ?? ""} />}
      <div className="station-picker-popup" hidden={!expanded}>
        <ul id={listId} role="listbox" aria-label="Subway stations">
          {expanded &&
            options.map((station, index) => (
              <li
                key={station.id}
                id={`${listId}-${station.id}`}
                role="option"
                aria-selected={station.id === selectedValue}
                className={`station-picker-row${index === activeIndex ? " active" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(station.id)}
              >
                <StationRow station={station} />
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
