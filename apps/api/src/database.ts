// Neon uses the PostgreSQL protocol. Each API feature retains its own bounded pool
// so a queue of report requests cannot consume the connections reserved for intake.

import pg from "pg";

/** Open a pool for one feature. Log a fixed diagnostic because driver errors can contain secrets. */
export function databasePool(url: string, max: number, failureMessage: string) {
  const pool = new pg.Pool({
    connectionString: url,
    max,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
    query_timeout: 8000,
  });

  pool.on("error", () => console.error(failureMessage));
  return pool;
}
