// Gives visitors a path back to the estimator when a report link is missing.

import Link from "next/link";

// Avoid reflecting the requested token or exposing any other reports.
export default function Missing() {
  return (
    <main className="wrap intro">
      <h1>Report not found</h1>
      <p>
        Check the shared link or <Link href="/">start a new estimate</Link>.
      </p>
    </main>
  );
}
