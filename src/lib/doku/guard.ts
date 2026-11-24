/**
 * Shared staging safety gate for EVERY outbound DOKU call.
 * When PAYMENT_PROVIDER_STUB=1 no network request may be made from any provider entrypoint.
 */
export class ProviderStubActiveError extends Error {
  constructor(entrypoint: string) {
    super(`PAYMENT_PROVIDER_STUB=1: live provider call blocked (${entrypoint})`)
    this.name = "ProviderStubActiveError"
  }
}

export function assertProviderNetworkAllowed(entrypoint: string): void {
  if (process.env.PAYMENT_PROVIDER_STUB === "1") throw new ProviderStubActiveError(entrypoint)
}
