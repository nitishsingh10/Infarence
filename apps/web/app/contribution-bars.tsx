// Lightweight CSS bars aligned row-for-row with the accessible text amounts in .plot.
// Avoids bundling a charting library on the initial route while preserving exact zero-axis scaling.

export default function ContributionBars({ chart }: { chart: { name: string; value: number }[] }) {
  const minVal = Math.min(0, ...chart.map((entry) => entry.value));
  const maxVal = Math.max(0, ...chart.map((entry) => entry.value));
  const span = maxVal - minVal || 1;
  const zeroPct = ((0 - minVal) / span) * 100;

  return (
    <div className="contrib-bars" aria-hidden="true">
      <span className="contrib-zero" style={{ left: `${zeroPct}%` }} />
      {chart.map((entry) => {
        const magnitude = (Math.abs(entry.value) / span) * 100;
        const width = entry.value === 0 ? 0 : Math.max(2, magnitude);
        const left = entry.value < 0 ? Math.max(0, zeroPct - width) : zeroPct;
        return (
          <div className="contrib-row" key={entry.name}>
            <span
              className={`contrib-fill ${entry.value < 0 ? "is-negative" : ""}`}
              style={{ left: `${left}%`, width: `${width}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}
