// Server-rendered full-width breakdown view for an immutable saved report.

import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { readReport, headline } from "../data";
import ReportView from "../report-view";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const report = await readReport(id);
  const robots = { index: false, follow: false };
  if (!report) {
    return { title: "Breakdown unavailable · Infarence", robots };
  }
  const { title } = headline(report);
  return {
    title: "Workload breakdown · " + title,
    description: "Full-page breakdown of saved LLM workload costs and eligible model options.",
    robots,
    referrer: "no-referrer",
  };
}

export default async function ReportBreakdownPage({ params }: Props) {
  const { id } = await params;
  const report = await readReport(id);
  if (report === null) {
    notFound();
  }
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <Link className="brand" href="/">
            <Image src="/icon.svg" width={34} height={34} alt="" unoptimized />
            Infarence
          </Link>
          <nav>
            <Link href="/">New estimate</Link>
          </nav>
        </div>
      </header>
      <main className="wrap">
        {report ? (
          <ReportView data={report} id={id} fullPage />
        ) : (
          <div className="intro">
            <h1>Report temporarily unavailable</h1>
            <p>
              We couldn’t load this estimate. <Link href={`/r/${id}/breakdown`}>Try again</Link>
            </p>
          </div>
        )}
      </main>
    </>
  );
}
