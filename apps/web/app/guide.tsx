"use client";

import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";
import { price } from "@infarence/engine";

export default function Guide() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <CircleHelp size={17} />
        How it works
      </button>
      <dialog ref={dialog} aria-labelledby="guide">
        <div className="flex items-center justify-between">
          <h2 id="guide">How it works</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={22} />
          </button>
        </div>
        <h3>1. Enter one month of usage</h3>
        <p>
          Count each API call as one request. A chat with five turns may send five requests. Use the
          average token counts from your API usage logs. Tokens are pieces of text, often shorter
          than a word.
        </p>
        <h3>2. Check each charge</h3>
        <p>
          Multiply monthly requests by average input tokens, then multiply by the input rate per
          million tokens. Repeat for output and add the charges. The annual estimate uses twelve
          identical months before rounding.
        </p>
        <h3>3. Try a different volume</h3>
        <p>
          Edit a field or select a preset. Estimates update in your browser. Reset example restores
          the starting numbers.
        </p>
        <p className="mt-5">
          This estimate uses OpenAI’s standard global text rates for <code>{price.model}</code>.
          Your invoice may include other charges or discounts.
        </p>
      </dialog>
    </>
  );
}
