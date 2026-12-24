// Render the same dated assessment for live calculations and frozen public reports.
// Never look up new evidence while displaying a historical decision.

import type { Snapshot } from "@infarence/engine";

type Assessment = Snapshot["analyses"][number]["alternatives"][number]["assessment"];

export default function CapabilityNote({ assessment }: { assessment: Assessment }) {
  if (!assessment) {
    return null;
  }
  const { comparison, support, applicationSource, benchmarkSource, checkedOn } = assessment;
  return (
    <div className="capability-note">
      <p>{comparison}</p>
      <p>{support}</p>
      {(benchmarkSource || applicationSource) && (
        <div className="flex flex-wrap items-center gap-x-3">
          {benchmarkSource && (
            <a href={benchmarkSource} target="_blank" rel="noreferrer">
              Benchmark ↗
            </a>
          )}
          {applicationSource && (
            <a href={applicationSource} target="_blank" rel="noreferrer">
              App models ↗
            </a>
          )}
          <span>Checked {checkedOn}</span>
        </div>
      )}
    </div>
  );
}
