import { useEffect, useState } from "react";
import { routes } from "./data.js";

export function useResource(load) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let active = true;
    load().then(
      (value) => {
        if (active) setState({ value });
      },
      () => {
        if (active) setState({ error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [load]);
  return state;
}

export function RouteBadge({ service }) {
  const background = routes[service] ?? routes.S;
  return (
    <span
      className={`route-badge ${["B", "D", "F", "M", "N", "Q", "R", "W", "G", "L", "S"].includes(service) ? "dark-ink" : ""} ${service === "SIR" ? "wide" : ""}`}
      style={{ "--service": background }}
    >
      {service}
    </span>
  );
}

export function RouteBadges({ services }) {
  return (
    <span
      className="route-badges"
      aria-label={`Services ${services.join(", ")}`}
    >
      {services.map((service) => (
        <RouteBadge key={service} service={service} />
      ))}
    </span>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Page({ category, title, description, children }) {
  return (
    <main className="page" id="main-content">
      <header className="page-heading">
        <p className="eyebrow">{category}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      {children}
    </main>
  );
}
