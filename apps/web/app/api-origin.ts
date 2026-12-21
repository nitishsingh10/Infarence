// Resolves the browser API location shared by intake and reporting. Each caller
// keeps its own transport validation and request deadline.

export function browserApiOrigin() {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const base = process.env.NEXT_PUBLIC_API_ORIGIN || (local ? "http://localhost:4000" : "");

  // A deployed frontend must never send a description or address to the visitor's localhost.
  if (!base) {
    throw new Error("unavailable");
  }
  return { base, local };
}
