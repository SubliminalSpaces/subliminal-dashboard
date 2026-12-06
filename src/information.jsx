import { Link } from "react-router-dom";
import { getPublication } from "./data.js";
import { Page, useResource } from "./ui.jsx";

export function Research() {
  return (
    <Page
      category="Study methodology"
      title="How we study subway environments"
      description="Subliminal Spaces explores perceived comfort and safety in urban transit through human ratings, text responses, and models of visual stimuli."
    >
      <div className="editorial-grid">
        <article>
          <p className="eyebrow">Phase I</p>
          <h2>Human responses to transit stimuli</h2>
          <p>
            Participants responded to registered subway images and audio. The
            engine reconstructs eligible exposures, aggregates responses by
            stimulus and research station group, and applies publication
            thresholds before releasing statistics.
          </p>
        </article>
        <article>
          <p className="eyebrow">Phase II</p>
          <h2>Modeling visual stimuli</h2>
          <p>
            Image-based models estimate comfort, perceived safety, and
            satisfaction from visual features. Evaluation groups related stimuli
            by station group. Predictions and evaluation metrics appear only for
            approved models.
          </p>
        </article>
        <article>
          <h2>Reading the measures</h2>
          <dl className="definition-list">
            <dt>Comfort and perceived safety</dt>
            <dd>
              Human ratings on separate 1–7 scales. Perceived safety measures
              participants’ impressions.
            </dd>
            <dt>Satisfaction</dt>
            <dd>
              An engine-derived score on a 0–1 scale. Higher values indicate
              higher satisfaction.
            </dd>
            <dt>Phase I stress proxy and SIS</dt>
            <dd>
              Research measures derived from participant responses. SIS uses a
              standardized release-specific population. Compare results within
              the documented scoring context of a release.
            </dd>
            <dt>Feelings and themes</dt>
            <dd>
              Published aggregates summarize usable text responses. Category
              percentages can overlap because one response can mention several
              themes.
            </dd>
          </dl>
        </article>
        <article>
          <h2>Reading the map</h2>
          <p>
            The map shows geographic subway service lines and station locations.
            Research applies to specific groups and stimuli. A complex can
            contain multiple distinct groups, including Canal Street’s Lexington
            Avenue and Broadway groups.
          </p>
          <p>
            Unobserved and suppressed cells remain visible on the network.
            Geography shows station locations and services. Use the MTA for
            current service changes and accessibility information.
          </p>
          <Link to="/analytics">Open research analytics</Link>
        </article>
      </div>
    </Page>
  );
}

export function About() {
  const publication = useResource(getPublication);
  return (
    <Page
      category="Project and sources"
      title="About Subliminal Spaces"
      description="Subliminal Spaces is a research project on the experience of urban transit environments. This atlas brings approved project findings together with New York City subway geography."
    >
      <div className="editorial-grid">
        <article>
          <h2>Project</h2>
          <p>
            <cite>
              Subliminal Spaces: A Multimodal Relational Framework for Modeling
              Subconscious Stress in Urban Transit Environments
            </cite>
          </p>
          <p>
            The Subliminal Engine produces the project’s analysis and
            publication bundles. This website presents the approved outputs.
          </p>
          <Link to="/research">Read the study methodology</Link>
        </article>
        <article>
          <h2>Active research publication</h2>
          {publication.loading ? (
            <p role="status">Checking publication status…</p>
          ) : publication.value ? (
            <dl className="definition-list">
              <dt>Release</dt>
              <dd>{publication.value.manifest.releaseId}</dd>
              <dt>Approved</dt>
              <dd>{publication.value.manifest.approvedAt.slice(0, 10)}</dd>
              <dt>Data version</dt>
              <dd>
                {publication.value.manifest.datasetVersion ?? "Unavailable"}
              </dd>
              <dt>Scoring and NLP versions</dt>
              <dd>
                {publication.value.manifest.scoreAlgorithmVersion} ·{" "}
                {publication.value.manifest.nlpExtractorVersion}
              </dd>
            </dl>
          ) : (
            <p>
              {publication.error
                ? "The release could not be loaded."
                : "No approved schema-v2 research release is available."}
            </p>
          )}
        </article>
        <article>
          <h2>Geographic sources</h2>
          <ul className="source-list">
            <li>
              <a href="https://data.ny.gov/Transportation/MTA-Subway-Stations/39hk-dx4f">
                MTA subway stations
              </a>
            </li>
            <li>
              <a href="https://data.ny.gov/Transportation/MTA-Subway-Stations-and-Complexes/5f5g-n3cz">
                MTA subway stations and complexes
              </a>
            </li>
            <li>
              <a href="https://catalog.data.gov/dataset/mta-subway-service-lines">
                MTA subway service lines
              </a>
            </li>
            <li>
              <a href="https://www.nyc.gov/content/planning/pages/resources/datasets/borough-boundaries">
                NYC Department of City Planning borough boundaries
              </a>
            </li>
          </ul>
        </article>
        <article>
          <h2>Responsible contributions</h2>
          <p>
            Photographs submitted for research are held for review. Public
            display requires separate permission and review.
          </p>
          <Link to="/contribute">Read the submission guidance</Link>
        </article>
      </div>
    </Page>
  );
}
