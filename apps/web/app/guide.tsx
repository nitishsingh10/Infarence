"use client";
import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";
import { checkedOn, models } from "@infarence/engine";

// Native dialogs manage focus, Escape, and return to the triggering button.
export default function Guide() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => ref.current?.showModal()} aria-haspopup="dialog">
        <CircleHelp size={17} />
        How it works
      </button>
      <dialog ref={ref} aria-labelledby="guide">
        <div className="flex items-center justify-between">
          <h2 id="guide">How it works</h2>
          <button aria-label="Close" onClick={() => ref.current?.close()}>
            <X size={22} />
          </button>
        </div>
        {/* Explain the assumptions before the visitor changes the sample. */}
        <h3>1. Separate tasks</h3>
        <p>
          Count monthly API calls and average tokens per call. Tokens are pieces of text. A repeated
          instruction can form a reusable prefix. A live response needs immediate processing, while
          ticket tags can wait.
        </p>
        <h3>2. Set the quality floor</h3>
        <p>
          Cheapest allows supported models. Good enough requires general or better. Frontier
          requires our highest task rating. RAG means answering from retrieved documents. Agentic
          tasks use multiple steps or tools.
        </p>
        <h3>3. Compare the bills</h3>
        <p>
          We multiply volumes by separate input and output rates, then compare complete bills. The
          starting point is standard global text pricing unless you enter existing discounts. No
          regional premiums, taxes, tool fees or actual invoice data are included.
        </p>
        <p>
          Request shares round down. Cache reuse depends on exact prefixes and expiry. Check hit
          rates in provider logs. For DeepSeek, peak hours are 01–04 and 06–10 UTC on weekdays
          outside Chinese public holidays. Off-peak rates are half price.
        </p>
        <p>
          Annual savings assume twelve identical months. Meterline’s fictional 20% commitment is
          optional. No live traffic is redirected.
        </p>
        {/* Provide direct catalog references even when the chosen scenario has no eligible winner. */}
        <h3>Rates checked {checkedOn}</h3>
        {models.map((m) => (
          <p key={m.id}>
            <a href={m.sources[0]} target="_blank" rel="noreferrer">
              {m.provider} · {m.name} ↗
            </a>{" "}
            · ${m.online.input} in / ${m.online.output} out per million
          </p>
        ))}
      </dialog>
    </>
  );
}
