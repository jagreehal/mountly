import type { DecisionState, ReleaseDecision, ReleaseReport } from "./types";
import "./release-readiness.css";

const NOTES: Partial<Record<DecisionState, string>> = {
  approved: "Approval recorded for this release.",
  held: "Release placed on hold.",
  error: "Decision was not recorded. Try again.",
};

export function ReleaseReadiness({
  report,
  decisionState = "idle",
  onDecide,
}: {
  report: ReleaseReport;
  decisionState?: DecisionState;
  onDecide?: (decision: ReleaseDecision) => void;
}) {
  const saving = decisionState === "saving";
  const meta = {
    Release: report.releaseId,
    Commit: report.commit,
    Owner: report.owner,
    Window: report.window,
  };
  return (
    <article className="release-docket" data-recommendation={report.recommendation}>
      <header className="docket-head">
        <div className="identity">
          <p className="eyebrow">Release docket · {report.environment}</p>
          <h1>{report.service}</h1>
          <p className="summary">{report.summary}</p>
        </div>
        <div className="verdict" role="group" aria-label={`${report.readiness}% ready`}>
          <span className="verdict-label">Readiness</span>
          <strong>{report.readiness}</strong>
          <span className="verdict-scale">/ 100</span>
        </div>
      </header>

      <dl className="release-meta">
        {Object.entries(meta).map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <section className="checks" aria-labelledby="checks-heading">
        <div className="section-heading">
          <h2 id="checks-heading">Preflight</h2>
          <span>
            {report.checks.filter((check) => check.state === "pass").length}/{report.checks.length}{" "}
            clear
          </span>
        </div>
        <ol>
          {report.checks.map((check, index) => (
            <li key={check.id} data-state={check.state}>
              <span className="check-index">{String(index + 1).padStart(2, "0")}</span>
              <div className="check-copy">
                <div className="check-line">
                  <h3>{check.label}</h3>
                  <strong>{check.value}</strong>
                </div>
                <p>{check.detail}</p>
              </div>
              <span className="state-mark" role="img" aria-label={check.state} />
            </li>
          ))}
        </ol>
      </section>

      <footer>
        <div className="recommendation">
          <span>Recommendation</span>
          <strong>
            {report.recommendation === "ship" ? "Window is clear" : "Hold for review"}
          </strong>
        </div>
        <div className="actions">
          <button
            className="secondary"
            type="button"
            disabled={saving}
            onClick={() => onDecide?.("hold")}
          >
            Hold release
          </button>
          <button
            className="primary"
            type="button"
            disabled={saving}
            onClick={() => onDecide?.("approve")}
          >
            {saving ? "Recording…" : "Approve window"}
          </button>
        </div>
        <p className="decision-note" role="status" aria-live="polite">
          {NOTES[decisionState]}
        </p>
      </footer>
    </article>
  );
}
