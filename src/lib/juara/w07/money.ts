/**
 * W07 pure money helpers. No network, DB, framework or provider dependency.
 * Money is an exact integer amount of minor units (scale 2 = cents-of-rupiah),
 * carried as a canonical string. Never use JS `number` for money arithmetic.
 */

export interface MoneyDTO {
  amountMinor: string
  currency: "IDR"
  scale: 2
}

export type WeightBps = string | bigint | number

export class MoneyError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = "MoneyError"
    this.code = code
  }
}

function fail(code: string, message: string): never {
  throw new MoneyError(code, message)
}

const CANONICAL_INTEGER = /^-?[1-9]\d*$|^0$/
const CANONICAL_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
/** Exact MoneyDTO schema: no extra/encrypted/nested keys may enter identity or serialization. */
const MONEY_KEYS = new Set(["amountMinor", "currency", "scale"])

export function isCanonicalIntegerString(value: unknown): value is string {
  return typeof value === "string" && CANONICAL_INTEGER.test(value)
}

export function assertCanonicalIntegerString(
  value: unknown,
  code = "INVALID_MINOR_UNIT"
): asserts value is string {
  if (!isCanonicalIntegerString(value)) fail(code, "amountMinor wajib string integer kanonik")
}

export function assertMoney(value: unknown): asserts value is MoneyDTO {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("INVALID_MONEY_TYPE", "Money harus objek")
  }
  const m = value as Record<string, unknown>
  const unknown = Object.keys(m).filter((key) => !MONEY_KEYS.has(key))
  if (unknown.length > 0) {
    fail("UNKNOWN_MONEY_FIELD", `Field MoneyDTO tidak dikenal: ${unknown.join(", ")}`)
  }
  if (m.currency !== "IDR") fail("UNSUPPORTED_CURRENCY", "Hanya IDR yang didukung")
  if (m.scale !== 2) fail("UNSUPPORTED_SCALE", "Skala moneter W07 harus 2")
  assertCanonicalIntegerString(m.amountMinor)
}

export function moneyFromMinor(amountMinor: string): MoneyDTO {
  const dto = { amountMinor, currency: "IDR" as const, scale: 2 as const }
  assertMoney(dto)
  return dto
}

function formatScaled(magnitude: bigint, scale: number, negative: boolean): string {
  const digits = magnitude.toString().padStart(scale + 1, "0")
  const body = scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
  return negative ? `-${body}` : body
}

/** Exact decimal-string rounding, half ties away from zero (also for negatives). */
export function roundHalfUpDecimal(decimalString: string, scale = 2): string {
  if (!Number.isInteger(scale) || scale < 0) fail("INVALID_SCALE", "Skala harus integer non-negatif")
  if (typeof decimalString !== "string" || !CANONICAL_DECIMAL.test(decimalString)) {
    fail("INVALID_DECIMAL", "Decimal wajib string kanonik")
  }
  const negative = decimalString.startsWith("-")
  const unsigned = negative ? decimalString.slice(1) : decimalString
  const [whole, fraction = ""] = unsigned.split(".")
  const power = BigInt(10) ** BigInt(scale)
  let magnitude = BigInt(whole) * power

  if (fraction.length <= scale) {
    magnitude += BigInt(fraction.padEnd(scale, "0") || "0")
    return formatScaled(magnitude, scale, negative && magnitude !== BigInt(0))
  }

  const kept = fraction.slice(0, scale)
  const discarded = fraction.slice(scale)
  magnitude += BigInt(kept || "0")
  // Any discarded first digit >= 5 is at least half; half ties go away from zero.
  if (discarded[0] >= "5") magnitude += BigInt(1)
  return formatScaled(magnitude, scale, negative && magnitude !== BigInt(0))
}

function decimalToMinor(decimalString: string): string {
  const rounded = roundHalfUpDecimal(decimalString, 2)
  const negative = rounded.startsWith("-")
  const unsigned = negative ? rounded.slice(1) : rounded
  const [whole, fraction] = unsigned.split(".")
  const digits = `${whole}${fraction ?? ""}`.replace(/^0+(?=\d)/, "")
  return negative && digits !== "0" ? `-${digits}` : digits
}

export function moneyFromDecimal(decimalString: string): MoneyDTO {
  return moneyFromMinor(decimalToMinor(decimalString))
}

export function addMoney(a: MoneyDTO, b: MoneyDTO): MoneyDTO {
  assertMoney(a)
  assertMoney(b)
  return moneyFromMinor((BigInt(a.amountMinor) + BigInt(b.amountMinor)).toString())
}

export function subtractMoney(a: MoneyDTO, b: MoneyDTO): MoneyDTO {
  assertMoney(a)
  assertMoney(b)
  return moneyFromMinor((BigInt(a.amountMinor) - BigInt(b.amountMinor)).toString())
}

export function toDecimalString(value: MoneyDTO): string {
  assertMoney(value)
  const raw = BigInt(value.amountMinor)
  return formatScaled(raw < BigInt(0) ? -raw : raw, value.scale, raw < BigInt(0))
}

/** Exact proportional split; residual is deterministic and belongs to the last recipient. */
export function allocateMoney(total: MoneyDTO | string, weightsBps: readonly WeightBps[]): MoneyDTO[] {
  const totalDto = typeof total === "string" ? moneyFromMinor(total) : total
  assertMoney(totalDto)
  if (!Array.isArray(weightsBps) || weightsBps.length === 0) {
    fail("INVALID_WEIGHTS", "weightsBps harus array non-kosong")
  }
  const weights: bigint[] = []
  let sum = BigInt(0)
  for (const raw of weightsBps) {
    let weight: bigint
    if (typeof raw === "bigint") weight = raw
    else if (typeof raw === "number" && Number.isSafeInteger(raw)) weight = BigInt(raw)
    else if (isCanonicalIntegerString(raw)) weight = BigInt(raw)
    else fail("INVALID_WEIGHT", "Bobot wajib integer kanonik atau bigint")
    if (weight < BigInt(0)) fail("INVALID_WEIGHT", "Bobot tidak boleh negatif")
    weights.push(weight)
    sum += weight
  }
  if (sum !== BigInt(10000)) fail("INVALID_WEIGHT_SUM", "Jumlah bobot wajib 10000 bps")
  let lastPositive = -1
  for (let i = 0; i < weights.length; i++) if (weights[i] > BigInt(0)) lastPositive = i
  if (lastPositive < 0) fail("INVALID_WEIGHT_SUM", "Harus ada setidaknya satu bobot positif")

  const totalMinor = BigInt(totalDto.amountMinor)
  let consumed = BigInt(0)
  const parts: bigint[] = []
  for (let i = 0; i < weights.length; i++) {
    // Residual belongs to the deterministic LAST POSITIVE recipient, never a zero-weight one.
    if (i === lastPositive) {
      parts.push(totalMinor - consumed)
    } else {
      const part = (totalMinor * weights[i]) / BigInt(10000)
      parts.push(part)
      consumed += part
    }
  }
  return parts.map((part) => moneyFromMinor(part.toString()))
}


/** Canonical parser used by DTO validators and fixture contracts. Always returns a fresh projection. */
export function parseMoney(value: unknown): MoneyDTO {
  assertMoney(value)
  // Never alias caller input: mutate the source afterwards and this DTO/serialization stays stable.
  return moneyFromMinor(value.amountMinor)
}

/** Relative-weight allocation for fixtures/contracts that do not use basis points. */
export function allocateResidual(total: MoneyDTO | string, weights: readonly WeightBps[]): MoneyDTO[] {
  const totalDto = typeof total === "string" ? moneyFromMinor(total) : total
  // Every public allocator validates the total DTO before any arithmetic: no USD/scale9 conversion.
  assertMoney(totalDto)
  if (!Array.isArray(weights) || weights.length === 0) fail("INVALID_WEIGHTS", "Bobot wajib array non-kosong")
  const parsed = weights.map((raw) => {
    if (typeof raw === "bigint") return raw
    if (typeof raw === "number" && Number.isSafeInteger(raw)) return BigInt(raw)
    if (isCanonicalIntegerString(raw)) return BigInt(raw)
    return fail("INVALID_WEIGHT", "Bobot wajib integer non-negatif")
  })
  if (parsed.some((w) => w < BigInt(0))) fail("INVALID_WEIGHT", "Bobot tidak boleh negatif")
  const sum = parsed.reduce((a, b) => a + b, BigInt(0))
  if (sum <= BigInt(0)) fail("INVALID_WEIGHT_SUM", "Jumlah bobot harus positif")
  let lastPositive = -1
  for (let i = 0; i < parsed.length; i++) if (parsed[i] > BigInt(0)) lastPositive = i
  if (lastPositive < 0) fail("INVALID_WEIGHT_SUM", "Harus ada setidaknya satu bobot positif")
  const totalMinor = BigInt(totalDto.amountMinor)
  let consumed = BigInt(0)
  return parsed.map((weight, i) => {
    // Residual belongs to the deterministic LAST POSITIVE recipient, never a zero-weight one.
    const part = i === lastPositive ? totalMinor - consumed : totalMinor * weight / sum
    consumed += part
    return moneyFromMinor(part.toString())
  })
}
