import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles.css";

const Explore = lazy(() => import("./explore.jsx"));
const Analytics = lazy(() => import("./analytics.jsx"));
const Contribute = lazy(() => import("./contribute.jsx"));
const Research = lazy(() =>
  import("./information.jsx").then(({ Research }) => ({ default: Research })),
);
const About = lazy(() =>
  import("./information.jsx").then(({ About }) => ({ default: About })),
);
const links = [
  ["/", "Explore"],
  ["/analytics", "Analytics"],
  ["/research", "Research"],
  ["/contribute", "Contribute"],
  ["/about", "About"],
];

function App() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = globalThis.localStorage.getItem("subliminal-theme");
      return ["light", "dark", "system"].includes(saved) ? saved : "system";
    } catch {
      return "system";
    }
  });
  const [resolved, setResolved] = useState(() =>
    globalThis.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light",
  );
  useEffect(() => {
    const preference = globalThis.matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      const mode =
        theme === "system" ? (preference.matches ? "dark" : "light") : theme;
      globalThis.document.documentElement.dataset.theme = mode;
      setResolved(mode);
    }
    apply();
    preference.addEventListener("change", apply);
    try {
      globalThis.localStorage.setItem("subliminal-theme", theme);
    } catch {
      /* Storage may be unavailable. */
    }
    return () => preference.removeEventListener("change", apply);
  }, [theme]);

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <NavLink to="/" className="brand" aria-label="Subliminal Spaces home">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            <strong>Subliminal Spaces</strong>
            <small>New York City research atlas</small>
          </span>
        </NavLink>
        <nav className="site-nav" aria-label="Main navigation">
          {links.map(([path, name]) => (
            <NavLink key={path} to={path} end>
              {name}
            </NavLink>
          ))}
        </nav>
        <label className="theme-select">
          <span aria-hidden="true">◐</span>
          <span className="sr-only">Color theme</span>
          <select
            value={theme}
            onChange={(event) => setTheme(event.target.value)}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </header>
      <Suspense
        fallback={
          <main id="main-content" className="page">
            <p role="status">Loading atlas…</p>
          </main>
        }
      >
        <Routes>
          <Route path="/" element={<Explore theme={resolved} />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/research" element={<Research />} />
          <Route path="/contribute" element={<Contribute />} />
          <Route path="/about" element={<About />} />
          <Route
            path="*"
            element={
              <main className="page" id="main-content">
                <h1>Page not found</h1>
                <NavLink to="/">Return to the atlas</NavLink>
              </main>
            }
          />
        </Routes>
      </Suspense>
    </>
  );
}

createRoot(globalThis.document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
