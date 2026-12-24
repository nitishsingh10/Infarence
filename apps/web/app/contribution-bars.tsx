// Load Recharts independently of the accessible labels and exact currency values.
// The parent reserves the plotting area so drawing the bars never shifts the amounts.
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, ReferenceLine } from "recharts";

export default function ContributionBars({ chart }: { chart: { name: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={chart}
        layout="vertical"
        margin={{ left: 1, right: 1, top: 0, bottom: 0 }}
        accessibilityLayer={false}
      >
        <XAxis
          type="number"
          hide
          domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
        />
        <YAxis type="category" dataKey="name" hide />
        <ReferenceLine x={0} stroke="#d1cbe9" />
        <Bar dataKey="value" fill="#7559eb" radius={4} barSize={11} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
