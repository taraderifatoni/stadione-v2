/** Server-only provider selector. Stub mode requires an explicitly verified non-production env. */
export function useStubProvider(): boolean {
  if (process.env.PAYMENT_PROVIDER_STUB !== "1") return false
  if (process.env.NODE_ENV === "production" && process.env.JUARA_STAGING !== "1") {
    throw new Error("PAYMENT_PROVIDER_STUB refused: production environment without JUARA_STAGING=1")
  }
  return true
}
