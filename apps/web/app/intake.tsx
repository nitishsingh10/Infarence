// Keep entry buttons and cache cleanup available without loading the intake forms.
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Compass, Sparkles } from "lucide-react";
import type { Draft } from "./drafts";
import { refreshIntakeExpiry } from "./intake-client";

const IntakeDialog = dynamic(() => import("./intake-dialog"), {
  loading: () => <span role="status">Opening form…</span>,
});

// Only a confirmed set of editable fields can cross into the manual estimator.
export type IntakeProps = {
  count: number;
  personalCount: number;
  apply: (rows: Draft[], replace: boolean) => void;
};

// Keep the opener mounted so native dialog focus restoration works after a cancel or confirmation.
export default function Intake(props: IntakeProps) {
  const [mode, setMode] = useState<"guided" | "precise" | null>(null);

  useEffect(() => {
    // Prune expired drafts even if this visit stays entirely in the manual form.
    refreshIntakeExpiry();
    window.addEventListener("pageshow", refreshIntakeExpiry);
    return () => window.removeEventListener("pageshow", refreshIntakeExpiry);
  }, []);

  return (
    <>
      <div className="intake-options">
        <button className="describe" aria-haspopup="dialog" onClick={() => setMode("guided")}>
          <Compass size={18} />
          <span>
            Guided estimate<small>No token counts needed</small>
          </span>
        </button>
        <button className="describe" aria-haspopup="dialog" onClick={() => setMode("precise")}>
          <Sparkles size={17} /> Describe workloads with AI
        </button>
      </div>
      {mode && <IntakeDialog {...props} guided={mode === "guided"} dismiss={() => setMode(null)} />}
    </>
  );
}
