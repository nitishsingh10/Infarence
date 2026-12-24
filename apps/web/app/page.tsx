// Renders the home page shell and mounts the interactive estimator.

import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { checkedOn, models } from "@infarence/engine";
import Guide, { CatalogFreshnessNote } from "./guide";
import Estimator from "./estimator";
import { ShinyText } from "./reactbits";

// Keep the surrounding shell static. The estimator owns draft state and calculations.
export default function Home() {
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
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <span className="hero-badge">
            <ShinyText
              text={`Deterministic cost engine · 6 providers · ${models.length} hosted models`}
            />
          </span>
          <h1>LLM cost optimizer</h1>
          <p>Estimate your monthly bill and see which changes could cut costs.</p>
        </div>
        <Estimator />
        {/* Surface local storage and the catalog date without implying a live quote. */}
        <footer className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <ShieldCheck size={16} />
            Estimates run locally. AI descriptions go to Groq. Saving creates a public link.
          </span>
          <CatalogFreshnessNote fallbackDate={checkedOn} />
        </footer>
      </main>
    </>
  );
}
