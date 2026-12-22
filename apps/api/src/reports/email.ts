// Sends a transactional report link using the Resend HTTP API and a stable retry key.

// Send only the transactional link. The recipient, report ID and sender come from validated
// inputs or server configuration. No user-authored HTML or lead metadata enters the message.
export type Mailer = (to: string, reportId: string, leadId: string) => Promise<boolean>;

/** Bind server credentials once. The stored lead ID stays stable across manual retries. */
export function resend(key: string, from: string, origin: string, send = fetch): Mailer {
  return async (to, reportId, leadId) => {
    const link = new URL("/r/" + reportId, origin).href;
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
        "Idempotency-Key": "infarence-report/" + leadId,
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Your Infarence cost report",
        text: [
          "Your saved Infarence report is ready.",
          link,
          "Anyone with this link can see models, usage, assumptions and estimated costs. " +
            "Your contact details stay private.",
          "You received this email because a report link was requested for this address.",
        ].join("\n\n"),
      }),
    });

    // Acceptance is not inbox delivery. Ignore raw errors and never log addresses or API keys.
    if (!response.ok) {
      return false;
    }
    const body = await response.json();
    return typeof body?.id === "string" && body.id.length > 0;
  };
}
