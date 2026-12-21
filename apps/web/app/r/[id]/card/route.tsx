// Generates the public preview image from stored amounts, without any private lead data.

import { ImageResponse } from "next/og";
import { readReport, headline } from "../data";

// Use only the frozen headline and workload count. No caller-supplied text enters the PNG.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await readReport(id);
  if (!report) {
    return new Response(null, { status: report === null ? 404 : 503 });
  }
  const { label, value } = headline(report);
  const color = label === "Monthly increase" ? "#ffbab7" : "#76efd6";
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: 70,
        color: "white",
        background: "linear-gradient(115deg, #181830, #302461)",
      }}
    >
      {/* Repeat the stacked brand mark as a watermark drawn entirely on the server. */}
      <svg
        width="435"
        height="435"
        viewBox="0 0 36 36"
        style={{ position: "absolute", right: 20, top: 88 }}
        fill="#57489a"
      >
        <path d="M2 10 18 2l16 8-16 8z" />
        <path d="m2 18 5-2.5 11 5.6 11-5.6 5 2.5-16 8z" />
        <path d="m2 26 5-2.5 11 5.6 11-5.6 5 2.5-16 8z" />
      </svg>
      <div style={{ display: "flex", fontSize: 50, fontWeight: 700, letterSpacing: -2 }}>
        Infarence
      </div>
      <div style={{ display: "flex", fontSize: 36, marginTop: 85, color: "#e2dfff" }}>
        {label} · USD
      </div>
      <div
        style={{
          display: "flex",
          fontSize: Math.min(126, Math.floor(1320 / value.length)),
          fontWeight: 700,
          color,
          marginTop: 14,
        }}
      >
        {value}
      </div>
      <div style={{ display: "flex", marginTop: "auto", fontSize: 30, color: "#d4d2ed" }}>
        LLM cost estimate · {report.analyses.length}{" "}
        {report.analyses.length === 1 ? "workload" : "workloads"}
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, immutable" } },
  );
}
