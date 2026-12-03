type ErrorContext = Record<string, unknown>;

export function reportClientError(error: unknown, context: ErrorContext = {}) {
  const details = {
    source: 'client_error_boundary',
    ...context,
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  };

  // Keep diagnostics local until an independently managed telemetry provider is configured.
  console.error('[Genesis]', details);
}
