/* eslint-disable */
// Menghubungkan kode koleksi (SB-01 ...) dengan pelukis motifnya.
import { DES } from './lama.js'
import { setG } from './alat.js'
import sb from './sb.js'
import pd from './pd.js'
import lr from './lr.js'
import es from './es.js'
import lama from './lama-cfg.json'

const NEW = { SB: sb, PD: pd, LR: lr, ES: es }

/** Mengembalikan { paint(g, colors), py, plate } untuk satu kode, atau null. */
export function painterFor(code) {
  const old = lama[code]
  if (old) return { paint: (g, c) => DES[old.design](g, c), py: old.py || null, plate: false }
  const row = NEW[code.slice(0, 2)]?.[Number(code.slice(3)) - 1]
  if (!row) return null
  return {
    paint: (g, c) => { setG(g); row[4](c) },
    py: row[3].py || null,
    plate: row[3].plate === 1,
  }
}
