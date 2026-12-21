// Renders the public report and social metadata on the server for browsers and crawlers.

import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { readReport, headline } from "./data";
import ReportView from "./report-view";

type Props = { params: Promise<{ id: string }> };

// Social crawlers receive absolute URLs from trusted configuration, never the incoming Host header.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const report = await readReport(id);
  const robots = { index: false, follow: false };
  if (!report) {
    return { title: "Report unavailable · Infarence", robots };
  }
  const { title } = headline(report);
  const description =
    "A saved LLM cost estimate with workload volumes, model choices and technical trade-offs.";
  const url = new URL("/r/" + id, process.env.SITE_ORIGIN || "http://localhost:3000").href;
  const image = { url: url + "/card", width: 1200, height: 630, alt: title, type: "image/png" };
  return {
    title,
    description,
    robots,
    referrer: "no-referrer",
    openGraph: { type: "website", title, description, url, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

// Server rendering makes the complete saved report available without running client scripts.
export default async function ReportPage({ params }: Props) {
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
          <ReportView data={report} id={id} />
        ) : (
          <div className="intro">
            <h1>Report temporarily unavailable</h1>
            <p>
              We couldn’t load this estimate. <Link href={"/r/" + id}>Try again</Link>
            </p>
          </div>
        )}
      </main>
    </>
  );
}
