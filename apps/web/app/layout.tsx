// Sets application-wide metadata, language, typography and styles.

import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { CurrencyProvider } from "./currency";

// Describe the public estimator without including any saved workload details.
export const metadata: Metadata = {
  title: "Infarence · LLM cost optimizer",
  description:
    "Estimate your monthly LLM bill from requests and token usage at published API rates.",
};

// Use the local font and declare the document language for assistive technology.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <CurrencyProvider>{children}</CurrencyProvider>
      </body>
    </html>
  );
}
