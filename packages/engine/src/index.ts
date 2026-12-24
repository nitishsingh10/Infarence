// Public engine API shared by Next.js, Express and consumers of the original estimator.

export { price } from "./pricing.ts";
export { workloadSchema, estimateMonthlyCost, type Workload } from "./single-model.ts";

// Validate workload rows, price destinations, then rank complete plans.
export * from "./catalog.ts";
export * from "./quality.ts";
export * from "./capability.ts";
export * from "./workloads.ts";
export * from "./plans.ts";
export { USD, type Group } from "./billing.ts";

// Export the draft contract separately from confirmed billable rows.
export * from "./intake.ts";

// Public reporting and private lead contracts share validation across both apps.
export * from "./reports.ts";

// Guided scenarios produce the same validated rows as manual entry.
export * from "./guided.ts";
