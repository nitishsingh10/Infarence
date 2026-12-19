import Image from "next/image";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { price } from "@infarence/engine";
import Guide from "./guide";
import Estimator from "./estimator";

export default function Home() {
  const checked = new Date(price.checkedOn).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <div className="brand flex items-center gap-2">
            <Image src="/icon.svg" width={34} height={34} alt="" unoptimized />
            Infarence
          </div>
          <nav className="flex items-center gap-6">
            <Guide />
            <a href={price.source} target="_blank" rel="noreferrer">
              OpenAI pricing <ArrowUpRight size={16} />
            </a>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <h1>LLM cost estimator</h1>
          <p>Estimate your monthly API bill from request volume and token usage.</p>
        </div>
        <Estimator />
        <footer className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <ShieldCheck size={16} />
            Calculated in your browser. No API key needed.
          </span>
          <a href={price.source} target="_blank" rel="noreferrer">
            OpenAI rates checked {checked} <ArrowUpRight size={14} />
          </a>
        </footer>
      </main>
    </>
  );
}
