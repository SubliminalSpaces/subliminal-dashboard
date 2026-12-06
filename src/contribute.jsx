import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { filterStations, getStations } from "./data.js";
import { Page, useResource } from "./ui.jsx";

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const maxPhotoBytes = 4 * 1024 * 1024;
let widgetScript;

function loadWidget() {
  if (!widgetScript)
    widgetScript = new Promise((resolve, reject) => {
      const script = globalThis.document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve(globalThis.turnstile);
      script.onerror = () => {
        widgetScript = null;
        script.remove();
        reject(new Error("Verification widget unavailable"));
      };
      globalThis.document.head.append(script);
    });
  return widgetScript;
}

async function getSubmissionStatus() {
  const response = await globalThis.fetch("/api/submissions", {
    headers: { Accept: "application/json" },
  });
  if (response.status === 503) return { enabled: false };
  if (!response.ok) throw new Error("Submission service unavailable");
  return response.json();
}

export default function Contribute() {
  const [parameters] = useSearchParams();
  const stations = useResource(getStations);
  const status = useResource(getSubmissionStatus);
  const enabled = Boolean(status.value?.enabled && siteKey);
  const widget = useRef(null);
  const widgetId = useRef(null);
  const [token, setToken] = useState("");
  const [stationId, setStationId] = useState(parameters.get("station") ?? "");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState(null);
  const [sending, setSending] = useState(false);
  const [received, setReceived] = useState(false);
  const features = stations.value?.features ?? [];
  const matching = filterStations(features, query, "", "").sort((a, b) =>
    a.properties.name.localeCompare(b.properties.name, undefined, {
      numeric: true,
    }),
  );
  const current = features.find(
    ({ properties }) => properties.stationId === stationId,
  );
  const candidates =
    current && !matching.includes(current) ? [current, ...matching] : matching;

  useEffect(() => {
    if (!enabled || received) return;
    let active = true;
    let widgetApi;
    loadWidget()
      .then((api) => {
        if (!active) return;
        widgetApi = api;
        widgetId.current = api.render(widget.current, {
          sitekey: siteKey,
          action: "atlas-submit",
          callback: setToken,
          "expired-callback": () => setToken(""),
          "error-callback": () => {
            setToken("");
            setMessage({
              error: true,
              text: "Verification is unavailable. Refresh and try again.",
            });
          },
        });
      })
      .catch(() => {
        if (active)
          setMessage({
            error: true,
            text: "Verification is unavailable. Refresh and try again.",
          });
      });
    return () => {
      active = false;
      if (widgetId.current !== null) widgetApi?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [enabled, received]);

  async function submit(event) {
    event.preventDefault();
    if (!enabled || !token || sending) return;
    const form = new globalThis.FormData(event.currentTarget);
    const photo = form.get("photo");
    if (
      !photo ||
      photo.size > maxPhotoBytes ||
      !["image/jpeg", "image/png"].includes(photo.type)
    ) {
      setMessage({
        error: true,
        text: "Choose a JPG or PNG photograph no larger than 4 MiB.",
      });
      return;
    }
    form.set("turnstile", token);
    setSending(true);
    setMessage(null);
    try {
      const response = await globalThis.fetch("/api/submissions", {
        method: "POST",
        body: form,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setMessage({
          error: true,
          text:
            payload.error ??
            "The photograph could not be submitted. Please try again.",
        });
        return;
      }
      setReceived(true);
    } catch {
      setMessage({
        error: true,
        text: "The photograph could not be submitted. Check your connection and try again.",
      });
    } finally {
      setSending(false);
      setToken("");
      if (widgetId.current !== null)
        globalThis.turnstile?.reset(widgetId.current);
    }
  }

  return (
    <Page
      category="Public research contributions"
      title="Contribute a photograph"
      description="Help document what New York City subway environments feel like. Submitted photographs are held privately for researcher review."
    >
      <div className="contribute-layout">
        <div>
          {!enabled && (
            <div className="service-notice" role="status">
              <strong>
                {status.loading
                  ? "Checking submission availability…"
                  : "Photo submissions are currently unavailable"}
              </strong>
              {!status.loading && (
                <p>
                  You can still explore the subway atlas and its public
                  research.
                </p>
              )}
            </div>
          )}
          {received ? (
            <div className="service-notice" role="status">
              <strong>Photograph received</strong>
              <p>Your contribution is pending researcher review.</p>
              <button
                className="button secondary"
                type="button"
                onClick={() => setReceived(false)}
              >
                Submit another
              </button>
            </div>
          ) : (
            <form className="submission-form" onSubmit={submit}>
              <fieldset disabled={!enabled || sending}>
                <legend>Photograph details</legend>
                <label>
                  Find your station
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter stations"
                  />
                </label>
                <label>
                  Station
                  <select
                    required
                    name="stationId"
                    value={stationId}
                    onChange={(event) => setStationId(event.target.value)}
                  >
                    <option value="">
                      {stations.loading
                        ? "Loading stations…"
                        : "Choose a subway station"}
                    </option>
                    {candidates.map(({ properties: item }) => (
                      <option key={item.stationId} value={item.stationId}>
                        {item.name} · {item.services.join("/")} · {item.borough}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Photograph{" "}
                  <span className="form-help">JPG or PNG, up to 4 MiB</span>
                  <input
                    required
                    type="file"
                    name="photo"
                    accept="image/jpeg,image/png"
                  />
                </label>
                <label>
                  Describe the environment
                  <textarea
                    name="description"
                    rows={4}
                    required
                    maxLength={500}
                    placeholder="What can you see in this part of the station?"
                  />
                </label>
                <label>
                  How did it feel? <span className="form-help">Optional</span>
                  <textarea name="feelings" rows={3} maxLength={300} />
                </label>
                {status.value?.inviteRequired && (
                  <label>
                    Invitation code
                    <input
                      required
                      type="password"
                      autoComplete="off"
                      name="invite"
                      maxLength={128}
                    />
                  </label>
                )}
                <label className="consent-control">
                  <input
                    required
                    type="checkbox"
                    name="researchConsent"
                    value="yes"
                  />
                  <span>
                    I consent to the research team using this photograph and my
                    description for research.
                  </span>
                </label>
                <label className="consent-control">
                  <input type="checkbox" name="publicDisplay" value="yes" />
                  <span>
                    I also give permission for the team to display this
                    photograph publicly after review. <small>Optional</small>
                  </span>
                </label>
                {enabled && <div ref={widget} />}
                {message && (
                  <p
                    className="form-error"
                    role={message.error ? "alert" : "status"}
                  >
                    {message.text}
                  </p>
                )}
                <button
                  type="submit"
                  className="button primary"
                  disabled={!enabled || !token || sending}
                >
                  {sending ? "Submitting…" : "Submit photograph"}
                </button>
              </fieldset>
            </form>
          )}
        </div>
        <aside className="contribute-guidance">
          <h2>Before you submit</h2>
          <p>
            Photograph the station environment. Avoid identifiable people,
            personal information, unlawful content, and locations where
            photography would put anyone at risk.
          </p>
          <p>
            Send a photograph you took and have permission to share. Your
            contribution will be reviewed before it can be used in research or
            shown publicly.
          </p>
          <Link to="/">Find the station on the map</Link>
        </aside>
      </div>
    </Page>
  );
}
