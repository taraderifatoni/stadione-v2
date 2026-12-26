import test from "node:test"
import assert from "node:assert/strict"
import {
  COMING_SOON_LOOK_OPTIONS,
  COMING_SOON_PRICE_LABEL,
  DEFAULT_LOOK_ID,
  HERO_PREVIEW_CAPTION,
  LOOK_OPTIONS,
  PREVIEW_SALES_CAPTION,
  WAITLIST_NOTICE,
  buildStudioQuotePayload,
  getLookOption,
  hasNumericPrice,
  lookBottomFor,
  lookIdForBottom,
  parseLookOptionId,
  quoteExtraIdrForLook,
  resolveLookOption,
  supportsLookOptions,
} from "../../src/lib/merch/look-options.ts"

test("pilihan celana dan setelan lengkap dan tidak memiliki harga angka apa pun", () => {
  const ids = COMING_SOON_LOOK_OPTIONS.map(o => o.id)
  assert.deepEqual(ids, ["shorts", "long_pants", "jogger", "set"])

  const labels = COMING_SOON_LOOK_OPTIONS.map(o => o.label)
  assert.deepEqual(labels, ["Celana pendek", "Celana panjang", "Jogger", "Setelan"])

  const setOpt = getLookOption("set")
  assert.equal(setOpt.detail, "Atasan + celana")

  for (const opt of COMING_SOON_LOOK_OPTIONS) {
    assert.equal(opt.priceLabel, COMING_SOON_PRICE_LABEL)
    assert.equal(opt.priceLabel, "Lihat harga paket")
    assert.equal(hasNumericPrice(opt.priceLabel), false, `priceLabel ${opt.id} tidak boleh berisi angka`)
    assert.equal(hasNumericPrice(opt.label), false, `label ${opt.id} tidak boleh berisi angka`)
    assert.equal(hasNumericPrice(opt.detail), false, `detail ${opt.id} tidak boleh berisi angka`)
    assert.equal(opt.previewOnly, true)
    assert.equal(opt.includedInQuote, false)
    assert.equal(quoteExtraIdrForLook(opt.id), 0)
  }

  for (const opt of LOOK_OPTIONS) {
    assert.equal(opt.includedInQuote, false)
    assert.equal(quoteExtraIdrForLook(opt.id), 0)
    assert.equal(hasNumericPrice(opt.priceLabel), false)
  }
})

test("teks daftar tunggu dan bahasa jualan sesuai aturan tanpa kalimat negatif lama", () => {
  assert.equal(WAITLIST_NOTICE, "Celana, setelan, jaket, dan hoodie dipilih di langkah Cek & kirim, lengkap dengan harga paketnya.")
  assert.equal(PREVIEW_SALES_CAPTION, "Lihat tampilan lengkap. Harga paket dipilih di langkah Cek & kirim.")
  assert.equal(HERO_PREVIEW_CAPTION, "Geser untuk memutar. Lihat tampilan lengkap, harga paket ada di langkah pesan.")
  assert.equal(PREVIEW_SALES_CAPTION.toLowerCase().includes("hanya untuk dilihat"), false)
  assert.equal(HERO_PREVIEW_CAPTION.toLowerCase().includes("hanya untuk dilihat"), false)
  assert.equal(hasNumericPrice(WAITLIST_NOTICE), false)
})

test("pemetaan tampilan ke manekin 3D menghormati kategori produk yang bisa memakai bawahan", () => {
  assert.equal(supportsLookOptions("Bola"), true)
  assert.equal(supportsLookOptions("Futsal"), true)
  assert.equal(supportsLookOptions("Hoodie"), true)
  assert.equal(supportsLookOptions("Topi"), false)
  assert.equal(supportsLookOptions("Tote bag"), false)

  assert.equal(lookBottomFor("top_only", "Bola"), "none")
  assert.equal(lookBottomFor("shorts", "Bola"), "shorts")
  assert.equal(lookBottomFor("long_pants", "Bola"), "jogger")
  assert.equal(lookBottomFor("jogger", "Bola"), "jogger")
  assert.equal(lookBottomFor("set", "Bola"), "shorts")

  // Aksesori non-atasan selalu kembali ke tampilan tanpa bawahan
  assert.equal(lookBottomFor("shorts", "Topi"), "none")
  assert.equal(lookBottomFor("set", "Tote bag"), "none")
  assert.equal(resolveLookOption("jogger", "Topi").id, "top_only")
})

test("parseLookOptionId dan lookIdForBottom menjaga pilihan tetap valid", () => {
  assert.equal(parseLookOptionId("shorts"), "shorts")
  assert.equal(parseLookOptionId("long_pants"), "long_pants")
  assert.equal(parseLookOptionId("jogger"), "jogger")
  assert.equal(parseLookOptionId("set"), "set")
  assert.equal(parseLookOptionId("top_only"), "top_only")
  assert.equal(parseLookOptionId("celana_tidak_ada"), null)
  assert.equal(parseLookOptionId(null), null)
  assert.equal(getLookOption("unknown").id, DEFAULT_LOOK_ID)

  assert.equal(lookIdForBottom("none", "shorts"), "top_only")
  assert.equal(lookIdForBottom("shorts", "set"), "set")
  assert.equal(lookIdForBottom("shorts", "jogger"), "shorts")
  assert.equal(lookIdForBottom("jogger", "long_pants"), "long_pants")
  assert.equal(lookIdForBottom("jogger", "shorts"), "jogger")
})

test("buildStudioQuotePayload tidak pernah menyertakan pilihan celana atau setelan ke penawaran", () => {
  const payload = buildStudioQuotePayload({
    designId: "des-123",
    designRevision: 2,
    qty: 12,
    size: "L",
    zone: "DIY",
    slotId: "slot-1",
    lookId: "set",
  })

  assert.deepEqual(payload, {
    kind: "single",
    designId: "des-123",
    designRevision: 2,
    qty: 12,
    size: "L",
    zone: "DIY",
    slotId: "slot-1",
  })
  assert.equal("lookId" in payload, false)
  assert.equal("bottom" in payload, false)
  assert.equal("set" in payload, false)
})
