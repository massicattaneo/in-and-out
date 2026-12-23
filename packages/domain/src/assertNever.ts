/**
 * Exhaustiveness guard for discriminated unions and Zod enums (OCP).
 * Any unhandled variant triggers a compile-time TypeScript error; if reached at
 * runtime via unvalidated external data, throws an explicit error instead of
 * silently falling through.
 */
export function assertNever(value: never, context?: string): never {
  const detail = context ? ` in ${context}` : "";
  throw new Error(`Unhandled discriminated union variant${detail}: ${String(value)}`);
}
