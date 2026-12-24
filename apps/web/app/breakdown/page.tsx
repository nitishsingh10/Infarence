// Dedicated full-width page for inspecting live workload breakdowns and model comparisons.

"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { optimize } from "@infarence/engine";
import Breakdown from "../breakdown";
import { examples, restore, storageKey, validate, type Draft } from "../drafts";
import { money, precision } from "../amounts";
import { CurrencyPicker, useCurrency } from "../currency";
import { SpotlightCard } from "../reactbits";

export default function BreakdownPage() {
  const router = useRouter();
  const { currency } = useCurrency();
  const [rows, setRows] = useState<Draft[]>(() => examples());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw !== null) {
          setRows(restore(raw));
        }
      } catch {
        // Keep built-in examples if storage cannot be read.
      }
      setReady(true);
    });
  }, []);

  const { valid } = useMemo(() => validate(rows), [rows]);
  const report = useMemo(() => (valid ? optimize(valid) : null), [valid]);
  const digits = report ? precision(report, currency.rate) : 2;
  const cash = (value: bigint) => money(value, digits, currency);

  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <Link className="brand" href="/">
            <Image src="/icon.svg" width={34} height={34} alt="" unoptimized />
            Infarence
          </Link>
          <nav className="flex items-center gap-3">
            <Link href="/">
              <ArrowLeft size={15} /> Back to estimator
            </Link>
          </nav>
        </div>
      </header>
      <main className="wrap full-breakdown">
        <div className="report-heading">
          <div>
            <h1>Full workload breakdown</h1>
            <p>
              Full-width comparison of your active workloads, optimization stages and eligible
              models in {currency.code}.
            </p>
          </div>
          <CurrencyPicker />
        </div>
        {!ready ? (
          <p className="estimator-loading" role="status">
            Loading workloads…
          </p>
        ) : !report ? (
          <div className="panel editor">
            <h2>Incomplete workloads</h2>
            <p className="hint mt-2">
              One or more workloads need attention before a full breakdown can be calculated.
            </p>
            <Link className="primary mt-4" href="/">
              <ArrowLeft size={16} /> Return to editor
            </Link>
          </div>
        ) : (
          <>
            {report.summary && (
              <SpotlightCard className="panel estimate breakdown-banner">
                <div className="breakdown-banner-grid">
                  <div>
                    <span>Current bill</span>
                    <strong>{cash(report.current)}</strong>
                  </div>
                  <div>
                    <span>Optimized bill</span>
                    <strong>{cash(report.summary.optimized)}</strong>
                  </div>
                  <div>
                    <span>
                      {report.summary.saving < 0n ? "Monthly increase" : "Monthly savings"}
                    </span>
                    <strong className={report.summary.saving < 0n ? "loss" : "saved"}>
                      {cash(
                        report.summary.saving < 0n ? -report.summary.saving : report.summary.saving,
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>Meterline (optional −20%)</span>
                    <strong>{cash(report.summary.committed)}/mo</strong>
                  </div>
                </div>
              </SpotlightCard>
            )}
            <Breakdown report={report} edit={(index) => router.push(`/?edit=${index}`)} />
          </>
        )}
      </main>
    </>
  );
}
