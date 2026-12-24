// Load Recharts independently of the accessible labels and exact currency values.
// The parent reserves the plotting area so drawing the bars never shifts the amounts.
import { BarChart, Bar, Cell, ResponsiveContainer, XAxis, YAxis, ReferenceLine } from "recharts";

export default function ContributionBars({ chart }: { chart: { name: string; value: number }[] }) {
  const animate =
    typeof window === "undefined" ||
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={chart}
        layout="vertical"
        margin={{ left: 1, right: 1, top: 0, bottom: 0 }}
        accessibilityLayer={false}
      >
        <defs>
          <linearGradient id="infarenceBarPositive" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6142e5" />
            <stop offset="100%" stopColor="#8b6eff" />
          </linearGradient>
          <linearGradient id="infarenceBarNegative" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#e24a62" />
            <stop offset="100%" stopColor="#c72b45" />
          </linearGradient>
        </defs>
        <XAxis
          type="number"
          hide
          domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
        />
        <YAxis type="category" dataKey="name" hide />
        <ReferenceLine x={0} stroke="#d1cbe9" />
        <Bar
          dataKey="value"
          radius={5}
          barSize={12}
          isAnimationActive={animate}
          animationDuration={580}
          animationEasing="ease-out"
        >
          {chart.map((entry) => (
            <Cell
              key={entry.name}
              fill={entry.value < 0 ? "url(#infarenceBarNegative)" : "url(#infarenceBarPositive)"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
