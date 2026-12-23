import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_DATA_PATH = path.join(__dirname, "data.json")

/** @typedef {Record<string, any>} Row */
/** @typedef {Record<string, Row[]>} MockDataset */

/**
 * Load fixture data JSON from disk.
 * @param {string} [dataPath]
 * @returns {MockDataset}
 */
export function loadFixtureData(dataPath = DEFAULT_DATA_PATH) {
  return JSON.parse(fs.readFileSync(dataPath, "utf8"))
}

/**
 * Split a string by top-level commas, respecting parentheses and double quotes.
 * @param {string} input
 * @returns {string[]}
 */
export function splitTopLevel(input) {
  const parts = []
  let cur = ""
  let depth = 0
  let inQuotes = false
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    if (ch === '"' && input[i - 1] !== "\\") {
      inQuotes = !inQuotes
      cur += ch
    } else if (!inQuotes && ch === "(") {
      depth += 1
      cur += ch
    } else if (!inQuotes && ch === ")") {
      depth = Math.max(0, depth - 1)
      cur += ch
    } else if (!inQuotes && depth === 0 && ch === ",") {
      if (cur.trim()) parts.push(cur.trim())
      cur = ""
    } else {
      cur += ch
    }
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

/**
 * Unquote a PostgREST string token if wrapped in double quotes.
 * @param {string} raw
 * @returns {string}
 */
function unquote(raw) {
  const trimmed = raw.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"')
  }
  return trimmed
}

/**
 * Compare a row value against a PostgREST filter operand string (e.g. "eq.active").
 * @param {any} rowVal
 * @param {string} expr
 * @returns {boolean}
 */
export function matchOperator(rowVal, expr) {
  if (expr.startsWith("not.")) {
    return !matchOperator(rowVal, expr.slice(4))
  }
  const dot = expr.indexOf(".")
  if (dot === -1) return false
  const op = expr.slice(0, dot)
  const rawArg = expr.slice(dot + 1)

  if (op === "is") {
    const target = rawArg.toLowerCase()
    if (target === "null") return rowVal === null || rowVal === undefined
    if (target === "true") return rowVal === true
    if (target === "false") return rowVal === false
    return false
  }

  if (op === "in") {
    let inner = rawArg.trim()
    if (inner.startsWith("(") && inner.endsWith(")")) inner = inner.slice(1, -1)
    if (!inner.trim()) return false
    const values = splitTopLevel(inner).map(unquote)
    return values.some((v) => valuesEqual(rowVal, v))
  }

  if (op === "eq") return valuesEqual(rowVal, unquote(rawArg))
  if (op === "neq") return !valuesEqual(rowVal, unquote(rawArg))

  if (op === "ilike" || op === "like") {
    if (rowVal === null || rowVal === undefined) return false
    const pattern = unquote(rawArg)
    const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&")
    const regexStr = "^" + escaped.replace(/[%*]/g, ".*").replace(/_/g, ".") + "$"
    const flags = op === "ilike" ? "i" : ""
    return new RegExp(regexStr, flags).test(String(rowVal))
  }

  if (op === "gt" || op === "gte" || op === "lt" || op === "lte") {
    if (rowVal === null || rowVal === undefined) return false
    const cmp = compareValues(rowVal, coerceComparable(rowVal, unquote(rawArg)))
    if (op === "gt") return cmp > 0
    if (op === "gte") return cmp >= 0
    if (op === "lt") return cmp < 0
    if (op === "lte") return cmp <= 0
  }

  if (op === "cs") {
    try {
      const wanted = JSON.parse(rawArg)
      if (Array.isArray(wanted) && Array.isArray(rowVal)) {
        return wanted.every((w) => rowVal.includes(w))
      }
      if (wanted && typeof wanted === "object" && rowVal && typeof rowVal === "object") {
        return Object.entries(wanted).every(([k, v]) => valuesEqual(rowVal[k], v))
      }
    } catch {
      return false
    }
    return false
  }

  return true
}

/**
 * Coerce a filter literal to match the type of rowVal when comparing.
 * @param {any} rowVal
 * @param {string} raw
 * @returns {any}
 */
function coerceComparable(rowVal, raw) {
  if (typeof rowVal === "number") {
    const n = Number(raw)
    return Number.isNaN(n) ? raw : n
  }
  return raw
}

/**
 * Loose equality matching PostgREST string query params against JS primitive values.
 * @param {any} rowVal
 * @param {any} target
 * @returns {boolean}
 */
function valuesEqual(rowVal, target) {
  if (rowVal === target) return true
  if (rowVal === null || rowVal === undefined) return false
  if (typeof rowVal === "boolean") {
    if (target === "true" || target === true) return rowVal === true
    if (target === "false" || target === false) return rowVal === false
    return false
  }
  if (typeof rowVal === "number") {
    const n = Number(target)
    return !Number.isNaN(n) && rowVal === n
  }
  return String(rowVal) === String(target)
}

/**
 * Compare two values for ordering / range filters.
 * @param {any} a
 * @param {any} b
 * @returns {number}
 */
function compareValues(a, b) {
  if (a === b) return 0
  if (a === null || a === undefined) return 1
  if (b === null || b === undefined) return -1
  if (typeof a === "number" && typeof b === "number") return a - b
  const sa = String(a)
  const sb = String(b)
  return sa < sb ? -1 : sa > sb ? 1 : 0
}

/**
 * Evaluate a PostgREST logical group expression like "(a.eq.1,b.ilike.%foo%,and(c.eq.2,d.gt.3))".
 * @param {Row} row
 * @param {"or"|"and"} combinator
 * @param {string} expr
 * @returns {boolean}
 */
function evalLogical(row, combinator, expr) {
  let inner = expr.trim()
  if (inner.startsWith("(") && inner.endsWith(")")) inner = inner.slice(1, -1)
  const clauses = splitTopLevel(inner)
  if (clauses.length === 0) return true
  const check = (clause) => {
    const trimmed = clause.trim()
    if (trimmed.startsWith("not.or(") && trimmed.endsWith(")")) {
      return !evalLogical(row, "or", trimmed.slice(6))
    }
    if (trimmed.startsWith("not.and(") && trimmed.endsWith(")")) {
      return !evalLogical(row, "and", trimmed.slice(7))
    }
    if (trimmed.startsWith("or(") && trimmed.endsWith(")")) {
      return evalLogical(row, "or", trimmed.slice(2))
    }
    if (trimmed.startsWith("and(") && trimmed.endsWith(")")) {
      return evalLogical(row, "and", trimmed.slice(3))
    }
    const dot = trimmed.indexOf(".")
    if (dot === -1) return false
    const col = trimmed.slice(0, dot)
    const rest = trimmed.slice(dot + 1)
    return matchOperator(row[col], rest)
  }
  return combinator === "or" ? clauses.some(check) : clauses.every(check)
}

const SINGULAR_TO_TABLE = {
  venue: "venues",
  court: "courts",
  academy: "academies",
  program: "programs",
  plan: "membership_plans",
  member: "members",
  student: "students",
  booking: "bookings",
  package: "visit_packages",
}

const TABLE_TO_SINGULAR = {
  venues: "venue",
  courts: "court",
  academies: "academy",
  programs: "program",
  membership_plans: "plan",
  members: "member",
  students: "student",
  bookings: "booking",
  visit_packages: "package",
}

/**
 * Resolve embedded relation name or fk column into a table name in dataset.
 * @param {string} targetName
 * @param {MockDataset} dataset
 * @returns {{ table: string | null; fkCol: string | null }}
 */
function resolveEmbedTarget(targetName, dataset) {
  // Strip PostgREST hints like "!inner" or "!fk_name"
  const clean = targetName.split("!")[0].trim()
  if (Object.prototype.hasOwnProperty.call(dataset, clean)) {
    const singular = TABLE_TO_SINGULAR[clean] || clean.replace(/s$/, "")
    return { table: clean, fkCol: `${singular}_id` }
  }
  if (clean.endsWith("_id")) {
    const stem = clean.slice(0, -3)
    const table = SINGULAR_TO_TABLE[stem] || `${stem}s`
    if (Object.prototype.hasOwnProperty.call(dataset, table)) {
      return { table, fkCol: clean }
    }
  }
  if (SINGULAR_TO_TABLE[clean] && Object.prototype.hasOwnProperty.call(dataset, SINGULAR_TO_TABLE[clean])) {
    return { table: SINGULAR_TO_TABLE[clean], fkCol: `${clean}_id` }
  }
  return { table: null, fkCol: null }
}

/**
 * Project a row according to PostgREST ?select= specification, resolving nested embeds from dataset.
 * @param {Row} row
 * @param {string} selectExpr
 * @param {string} currentTable
 * @param {MockDataset} dataset
 * @returns {Row}
 */
export function projectRow(row, selectExpr, currentTable, dataset) {
  if (!selectExpr || selectExpr.trim() === "*") return { ...row }
  const tokens = splitTopLevel(selectExpr)
  /** @type {Row} */
  const out = {}

  for (const token of tokens) {
    if (token === "*") {
      Object.assign(out, row)
      continue
    }

    const parenIdx = token.indexOf("(")
    if (parenIdx !== -1 && token.endsWith(")")) {
      const head = token.slice(0, parenIdx).trim()
      const subSelect = token.slice(parenIdx + 1, -1).trim()
      let alias = head.split("!")[0].trim()
      let targetSpec = head
      const colonIdx = head.indexOf(":")
      if (colonIdx !== -1) {
        alias = head.slice(0, colonIdx).trim()
        targetSpec = head.slice(colonIdx + 1).trim()
      }

      // If row already contains pre-nested data under alias, project it directly.
      if (Object.prototype.hasOwnProperty.call(row, alias) && row[alias] !== undefined) {
        const pre = row[alias]
        if (Array.isArray(pre)) {
          out[alias] = pre.map((item) =>
            item && typeof item === "object" ? projectRow(item, subSelect, alias, dataset) : item
          )
        } else if (pre && typeof pre === "object") {
          out[alias] = projectRow(pre, subSelect, alias, dataset)
        } else {
          out[alias] = pre
        }
        continue
      }

      const { table, fkCol } = resolveEmbedTarget(targetSpec, dataset)
      if (!table) continue

      const targetRows = dataset[table] || []
      if (fkCol && Object.prototype.hasOwnProperty.call(row, fkCol)) {
        const fkVal = row[fkCol]
        const found = targetRows.find((r) => valuesEqual(r.id, fkVal))
        out[alias] = found ? projectRow(found, subSelect, table, dataset) : null
      } else {
        const currentSingular = TABLE_TO_SINGULAR[currentTable] || currentTable.replace(/s$/, "")
        const reverseFk = `${currentSingular}_id`
        const matches = targetRows.filter((r) => valuesEqual(r[reverseFk], row.id))
        out[alias] = matches.map((m) => projectRow(m, subSelect, table, dataset))
      }
      continue
    }

    const colonIdx = token.indexOf(":")
    if (colonIdx !== -1) {
      const alias = token.slice(0, colonIdx).trim()
      const col = token.slice(colonIdx + 1).trim()
      if (Object.prototype.hasOwnProperty.call(row, col)) out[alias] = row[col]
      continue
    }

    const col = token.trim()
    if (Object.prototype.hasOwnProperty.call(row, col)) out[col] = row[col]
  }

  return out
}

/**
 * Execute a PostgREST-compatible read query against an in-memory dataset.
 * @param {MockDataset} dataset
 * @param {string} table
 * @param {URLSearchParams} params
 * @param {{ range?: string; prefer?: string; accept?: string }} [headers]
 * @returns {{ status: number; body: any; total: number; start: number; end: number; isSingle: boolean }}
 */
export function queryTable(dataset, table, params, headers = {}) {
  const source = Array.isArray(dataset[table]) ? dataset[table] : []
  let rows = source.slice()

  // 1. Filters
  for (const [key, val] of params.entries()) {
    if (key === "select" || key === "order" || key === "limit" || key === "offset") continue
    if (key === "or") {
      rows = rows.filter((r) => evalLogical(r, "or", val))
    } else if (key === "and") {
      rows = rows.filter((r) => evalLogical(r, "and", val))
    } else if (key === "not.or") {
      rows = rows.filter((r) => !evalLogical(r, "or", val))
    } else if (key === "not.and") {
      rows = rows.filter((r) => !evalLogical(r, "and", val))
    } else {
      rows = rows.filter((r) => matchOperator(r[key], val))
    }
  }

  // 2. Ordering
  const orderParam = params.get("order")
  if (orderParam) {
    const specs = splitTopLevel(orderParam).map((part) => {
      const segs = part.split(".")
      const col = segs[0]
      const desc = segs.includes("desc")
      const nullsFirst = segs.includes("nullsfirst")
      const nullsLast = segs.includes("nullslast")
      return { col, desc, nullsFirst, nullsLast }
    })
    rows.sort((a, b) => {
      for (const s of specs) {
        const va = a[s.col]
        const vb = b[s.col]
        const aNull = va === null || va === undefined
        const bNull = vb === null || vb === undefined
        if (aNull && bNull) continue
        if (aNull) return s.nullsFirst ? -1 : s.nullsLast ? 1 : s.desc ? -1 : 1
        if (bNull) return s.nullsFirst ? 1 : s.nullsLast ? -1 : s.desc ? 1 : -1
        const cmp = compareValues(va, vb)
        if (cmp !== 0) return s.desc ? -cmp : cmp
      }
      return 0
    })
  }

  const total = rows.length

  // 3. Pagination (offset/limit or Range header)
  let start = 0
  let end = rows.length - 1
  const rangeHeader = headers.range
  const offsetParam = params.get("offset")
  const limitParam = params.get("limit")

  if (rangeHeader && /^\d+-\d*$/.test(rangeHeader.trim())) {
    const [rStart, rEnd] = rangeHeader.trim().split("-")
    start = Math.max(0, Number.parseInt(rStart, 10) || 0)
    const parsedEnd = rEnd !== "" ? Number.parseInt(rEnd, 10) : rows.length - 1
    rows = rows.slice(start, parsedEnd + 1)
    end = start + rows.length - 1
  } else {
    if (offsetParam !== null) {
      start = Math.max(0, Number.parseInt(offsetParam, 10) || 0)
      rows = rows.slice(start)
    }
    if (limitParam !== null) {
      const lim = Math.max(0, Number.parseInt(limitParam, 10) || 0)
      rows = rows.slice(0, lim)
    }
    end = rows.length > 0 ? start + rows.length - 1 : -1
  }

  // 4. Projection
  const selectParam = params.get("select") || "*"
  const projected = rows.map((r) => projectRow(r, selectParam, table, dataset))

  // 5. Single object negotiation (.single() / .maybeSingle())
  const accept = (headers.accept || "").toLowerCase()
  const isSingle = accept.includes("application/vnd.pgrst.object+json")
  if (isSingle) {
    if (projected.length === 1) {
      return { status: 200, body: projected[0], total, start, end, isSingle: true }
    }
    return {
      status: 406,
      body: {
        code: "PGRST116",
        details: `The result contains ${projected.length} rows`,
        hint: null,
        message: "JSON object requested, multiple (or no) rows returned",
      },
      total,
      start,
      end,
      isSingle: true,
    }
  }

  return { status: 200, body: projected, total, start, end, isSingle: false }
}

/**
 * Create a read-only mock Supabase HTTP server.
 * @param {MockDataset} [dataset]
 * @returns {http.Server}
 */
export function createMockSupabaseServer(dataset = loadFixtureData()) {
  return http.createServer((req, res) => {
    const method = (req.method || "GET").toUpperCase()
    const origin = req.headers.origin || "*"
    const corsHeaders = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        req.headers["access-control-request-headers"] ||
        "apikey, authorization, content-type, accept, accept-profile, content-profile, prefer, range, range-unit, x-client-info, x-supabase-api-version",
      "Access-Control-Expose-Headers": "content-range, preference-applied",
      Vary: "Origin",
    }

    if (method === "OPTIONS") {
      res.writeHead(204, corsHeaders)
      res.end()
      return
    }

    const url = new URL(req.url || "/", "http://127.0.0.1")
    const pathname = url.pathname

    // Guest auth endpoint
    if (pathname === "/auth/v1/user") {
      if (method !== "GET" && method !== "HEAD") {
        res.writeHead(405, {
          ...corsHeaders,
          "Content-Type": "application/json",
          Allow: "GET, HEAD, OPTIONS",
        })
        res.end(JSON.stringify({ error: "Method Not Allowed", message: "Mock Supabase server is read-only" }))
        return
      }
      res.writeHead(401, { ...corsHeaders, "Content-Type": "application/json" })
      res.end(method === "HEAD" ? undefined : JSON.stringify({ code: 401, error: "unauthorized", message: "Invalid JWT", msg: "Invalid JWT" }))
      return
    }

    // Read-only enforcement for mutating methods
    if (method === "POST" || method === "PATCH" || method === "PUT" || method === "DELETE") {
      res.writeHead(405, {
        ...corsHeaders,
        "Content-Type": "application/json",
        Allow: "GET, HEAD, OPTIONS",
      })
      res.end(JSON.stringify({ error: "Method Not Allowed", message: "Mock Supabase server is read-only" }))
      return
    }

    // Health endpoint
    if (pathname === "/" || pathname === "/health") {
      res.writeHead(200, { ...corsHeaders, "Content-Type": "application/json" })
      res.end(method === "HEAD" ? undefined : JSON.stringify({ status: "ok", mode: "mock-supabase" }))
      return
    }

    // PostgREST table read: GET/HEAD /rest/v1/<table>
    const restMatch = pathname.match(/^\/rest\/v1\/([a-zA-Z0-9_]+)\/?$/)
    if (restMatch && (method === "GET" || method === "HEAD")) {
      const table = restMatch[1]
      const result = queryTable(dataset, table, url.searchParams, {
        range: typeof req.headers.range === "string" ? req.headers.range : undefined,
        prefer: typeof req.headers.prefer === "string" ? req.headers.prefer : undefined,
        accept: typeof req.headers.accept === "string" ? req.headers.accept : undefined,
      })

      const contentRange =
        result.end >= result.start && result.total > 0
          ? `${result.start}-${result.end}/${result.total}`
          : `*/${result.total}`

      /** @type {Record<string, string>} */
      const responseHeaders = {
        ...corsHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Range": contentRange,
      }

      if (method === "HEAD") {
        res.writeHead(result.status === 406 ? 200 : result.status, responseHeaders)
        res.end()
        return
      }

      res.writeHead(result.status, responseHeaders)
      res.end(JSON.stringify(result.body))
      return
    }

    res.writeHead(404, { ...corsHeaders, "Content-Type": "application/json" })
    res.end(method === "HEAD" ? undefined : JSON.stringify({ error: "Not Found", path: pathname }))
  })
}

/**
 * Start the mock server on host/port.
 * @param {{ port?: number; host?: string; dataset?: MockDataset }} [options]
 * @returns {Promise<{ server: http.Server; url: string; port: number }>}
 */
export function startMockServer(options = {}) {
  const port = options.port ?? Number(process.env.MOCK_SUPABASE_PORT || 54321)
  const host = options.host ?? process.env.MOCK_SUPABASE_HOST ?? "127.0.0.1"
  const server = createMockSupabaseServer(options.dataset ?? loadFixtureData())
  return new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, host, () => {
      const addr = server.address()
      const actualPort = typeof addr === "object" && addr ? addr.port : port
      resolve({ server, url: `http://${host}:${actualPort}`, port: actualPort })
    })
  })
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  startMockServer()
    .then(({ url }) => {
      console.log(`[mock-supabase] read-only server listening at ${url}`)
    })
    .catch((err) => {
      console.error("[mock-supabase] failed to start:", err.message)
      process.exit(1)
    })
}
