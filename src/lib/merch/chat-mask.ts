/**
 * Penyamaran kontak untuk chat pesanan. Pembeli dan mitra hanya boleh berbicara lewat Stadione,
 * jadi nomor HP, email, tautan dan akun medsos diganti penanda sebelum disimpan.
 * Fungsi murni tanpa dependensi supaya bisa diuji langsung.
 */
export const MASK = "[kontak disembunyikan]"

const DIGIT_WORDS: Record<string, string> = {
  nol: "0", kosong: "0", zero: "0", satu: "1", one: "1", dua: "2", two: "2", tiga: "3", three: "3",
  empat: "4", four: "4", lima: "5", five: "5", enam: "6", six: "6", tujuh: "7", seven: "7",
  delapan: "8", eight: "8", sembilan: "9", nine: "9",
}

const MIN_PHONE_DIGITS = 8

export interface MaskResult { text: string; masked: boolean; kinds: string[] }

function maskPhones(input: string, kinds: Set<string>): string {
  // Token: kata/angka atau pemisah. Cari rangkaian token digit (angka atau kata angka) berdekatan.
  const re = /([A-Za-z]+|\d+|[^A-Za-z\d]+)/g
  const parts = input.match(re) || []
  const out: string[] = []
  let i = 0
  const isSep = (s: string) => /^[^A-Za-z\d]+$/.test(s) && /^[\s.\-–—_()/,+]*$/.test(s) && s.length <= 3
  const isDigitTok = (s: string) => /^\d+$/.test(s) || DIGIT_WORDS[s.toLowerCase()] !== undefined || (s.toLowerCase() === "plus")
  while (i < parts.length) {
    if (!isDigitTok(parts[i])) { out.push(parts[i]); i++; continue }
    let j = i, digits = 0, lastTok = i
    while (j < parts.length) {
      if (isDigitTok(parts[j])) {
        const t = parts[j]
        digits += /^\d+$/.test(t) ? t.length : DIGIT_WORDS[t.toLowerCase()] !== undefined ? 1 : 0
        lastTok = j; j++
      } else if (isSep(parts[j]) && j + 1 < parts.length && isDigitTok(parts[j + 1])) j++
      else break
    }
    const run = parts.slice(i, lastTok + 1).join("")
    // Harga bertitik ribuan (Rp 1.250.000) bukan nomor telepon.
    const priceLike = /^\d{1,3}(\.\d{3})+$/.test(run.trim())
    const prev = out.slice(-2).join("").toLowerCase()
    const afterRp = /(rp|idr)\.?\s*$/.test(prev)
    if (digits >= MIN_PHONE_DIGITS && !priceLike && !afterRp) { out.push(MASK); kinds.add("telepon") }
    else out.push(run)
    i = lastTok + 1
  }
  return out.join("")
}

export function maskContacts(raw: string): MaskResult {
  const kinds = new Set<string>()
  let t = String(raw ?? "")
  const sub = (re: RegExp, kind: string) => { t = t.replace(re, () => { kinds.add(kind); return MASK }) }

  // email, termasuk "nama (at) domain (dot) com" dan "nama at domain dot com"
  sub(/[\w.+-]+\s*(?:@|\(\s*at\s*\)|\[\s*at\s*\]|\bat\b)\s*[\w-]+(?:\s*(?:\.|\(\s*dot\s*\)|\[\s*dot\s*\]|\bdot\b)\s*[a-z]{2,})+/gi, "email")
  // tautan dan domain
  sub(/\b(?:https?:\/\/|www\.)\S+/gi, "tautan")
  sub(/\b(?:wa\.me|t\.me|bit\.ly|linktr\.ee|instagram\.com|facebook\.com|tiktok\.com)\S*/gi, "tautan")
  sub(/\b[a-z0-9-]+\.(?:com|co\.id|id|net|org|me|link|ly|gl|app|shop|store)\b\S*/gi, "tautan")
  // akun: @nama, atau "ig: nama", "wa: ..."
  sub(/(?<![\w@])@[\w.]{3,}/g, "akun")
  sub(/\b(?:ig|instagram|wa|whatsapp|line|telegram|tele|tg|fb|facebook|tiktok)\b\s*[:=]\s*\S+/gi, "akun")
  // nomor telepon (juga yang dieja atau dipisah)
  t = maskPhones(t, kinds)
  // gabungkan penanda berurutan
  t = t.replace(new RegExp(`(?:${MASK.replace(/[[\]]/g, "\\$&")}\\s*){2,}`, "g"), MASK + " ").trim()
  return { text: t, masked: kinds.size > 0, kinds: [...kinds] }
}

export const MASK_NOTICE = "Demi keamanan pesananmu, nomor HP, email, dan tautan tidak bisa dikirim lewat chat. Semua komunikasi dan pembayaran tetap lewat Stadione supaya kamu terlindungi."
