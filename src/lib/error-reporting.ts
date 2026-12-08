// Local error reporting for Genesis OS (no third-party telemetry).
// Boundary-caught errors are logged to the console only; nothing is sent
// to any external service. Keep this file free of vendor-specific hooks.
export function reportAppError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  console.error("Genesis error", { ...context, error });
}
