/** Tiny in-memory stand-in for the Supabase client: just enough query surface for src/lib/payment. */
type Row = Record<string, any>
type Filter = (r: Row) => boolean

export class FakeDb {
  tables: Record<string, Row[]> = {}
  private seq = 1
  constructor(seed: Record<string, Row[]> = {}) {
    for (const [t, rows] of Object.entries(seed)) this.tables[t] = rows.map((r) => ({ id: `id${this.seq++}`, ...r }))
  }
  rows(t: string) { return (this.tables[t] ||= []) }
  /** Mimics the bookings_no_overlap exclusion constraint when a booking becomes active. */
  private checkConstraints(table: string, row: Row): { code: string; message: string } | null {
    if (table !== "bookings" || !["pending", "paid", "confirmed", "ongoing"].includes(row.status)) return null
    const clash = this.rows("bookings").find((o) => o.id !== row.id && o.court_slot_id === row.court_slot_id &&
      o.booking_date === row.booking_date && ["pending", "paid", "confirmed", "ongoing"].includes(o.status) &&
      o.start_time < row.end_time && row.start_time < o.end_time)
    return clash ? { code: "23P01", message: "conflicting key value violates exclusion constraint" } : null
  }
  from(table: string) { return new Query(this, table) }
  exec(q: Query) {
    const rows = this.rows(q.table).filter((r) => q.filters.every((f) => f(r)))
    if (q.op === "insert") {
      const incoming: Row[] = (Array.isArray(q.values) ? q.values : [q.values]).map((v: Row) => ({ id: `id${this.seq++}`, ...v }))
      if (q.table === "payment_issues") {
        for (const v of incoming) {
          if (this.rows(q.table).some((o) => o.reference_type === v.reference_type && o.reference_id === v.reference_id && o.kind === v.kind && !o.resolved_at))
            return { data: null, error: { code: "23505", message: "duplicate" } }
        }
      }
      this.rows(q.table).push(...incoming)
      return { data: q.single ? incoming[0] : incoming, error: null }
    }
    if (q.op === "update") {
      const done: Row[] = []
      for (const r of rows) {
        const next = { ...r, ...q.values }
        const err = this.checkConstraints(q.table, next)
        if (err) return { data: null, error: err }
        Object.assign(r, q.values)
        done.push(r)
      }
      return { data: q.wantRows ? (q.single ? done[0] ?? null : done) : null, error: null }
    }
    return { data: q.single ? rows[0] ?? null : rows, error: null }
  }
}

class Query {
  filters: Filter[] = []
  op: "select" | "insert" | "update" = "select"
  values: any
  single = false
  wantRows = false
  private db: FakeDb
  table: string
  constructor(db: FakeDb, table: string) { this.db = db; this.table = table }
  select() { if (this.op === "update" || this.op === "insert") this.wantRows = true; return this }
  insert(v: any) { this.op = "insert"; this.values = v; return this }
  update(v: Row) { this.op = "update"; this.values = v; return this }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this }
  in(c: string, vs: any[]) { this.filters.push((r) => vs.includes(r[c])); return this }
  order() { return this }
  limit() { return this }
  maybeSingle() { this.single = true; return Promise.resolve(this.db.exec(this)) }
  then(res: (v: any) => any, rej?: (e: any) => any) { return Promise.resolve(this.db.exec(this)).then(res, rej) }
}

export const asClient = (db: FakeDb) => db as any
