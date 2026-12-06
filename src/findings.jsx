import { score } from "./data.js";
import { Empty } from "./ui.jsx";

export const metricLabels = {
  comfort: "Comfort",
  safety: "Perceived safety",
  satisfaction: "Satisfaction",
  phase1Stress: "Phase I stress proxy",
  sis: "Subliminal Impact Score",
};
export const scales = {
  comfort: "1–7",
  safety: "1–7",
  satisfaction: "0–1",
  phase1Stress: "0–1",
  sis: "standardized",
};

export function ScoreGrid({ row, keys = Object.keys(metricLabels) }) {
  return (
    <dl className="metrics">
      {keys.map((key) => (
        <div key={key}>
          <dt>{metricLabels[key]}</dt>
          <dd>
            {score(row?.[key])}
            <small>{scales[key]}</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CategoryBars({ categories, title }) {
  return (
    <section className="finding-block">
      <h4>{title}</h4>
      {categories.length ? (
        <ul className="category-bars">
          {[...categories]
            .sort(
              (a, b) => b.percentOfValidResponses - a.percentOfValidResponses,
            )
            .map((category) => (
              <li key={category.id}>
                <div>
                  <span>{category.label}</span>
                  <span className="mono">
                    {score(category.percentOfValidResponses, 1)}%
                  </span>
                </div>
                <span className="bar-track" aria-hidden="true">
                  <i
                    style={{ width: `${category.percentOfValidResponses}%` }}
                  />
                </span>
                <small>
                  {category.mentioningResponseCount} mentioning responses ·{" "}
                  {category.totalMatches} matches
                </small>
              </li>
            ))}
        </ul>
      ) : (
        <p className="muted">No categories were released.</p>
      )}
    </section>
  );
}

export function Feelings({ entry }) {
  if (!entry || entry.suppressed)
    return (
      <Empty
        title={
          entry?.suppressed
            ? "Text measures are suppressed"
            : "No published feelings analysis"
        }
      >
        {entry?.suppressed
          ? "The group did not meet the publication’s participant threshold."
          : "Feelings summaries appear here when the research release includes them."}
      </Empty>
    );
  return (
    <>
      <p className="muted">
        {entry.nlpResponseCount} usable text responses from{" "}
        {entry.nlpParticipantCount} participants. Percentages use usable text
        responses as the denominator. A response can mention multiple
        categories.
      </p>
      <dl className="metrics compact">
        <div>
          <dt>Valence</dt>
          <dd>
            {score(entry.valence)}
            <small>−1 to 1</small>
          </dd>
        </div>
        <div>
          <dt>Arousal</dt>
          <dd>
            {score(entry.arousal)}
            <small>0–1</small>
          </dd>
        </div>
      </dl>
      <CategoryBars categories={entry.emotions} title="Emotions" />
      <CategoryBars categories={entry.topics} title="Environmental topics" />
      <section className="finding-block">
        <h4>Permitted keywords</h4>
        {entry.words.length ? (
          <ol className="keyword-list">
            {[...entry.words]
              .sort(
                (a, b) =>
                  b.responseCount - a.responseCount ||
                  a.word.localeCompare(b.word),
              )
              .map((word) => (
                <li key={word.word}>
                  <strong>{word.word}</strong>
                  <span>
                    {word.responseCount} responses · {word.occurrences} mentions
                  </span>
                </li>
              ))}
          </ol>
        ) : (
          <p className="muted">No keywords met the publication threshold.</p>
        )}
      </section>
    </>
  );
}
