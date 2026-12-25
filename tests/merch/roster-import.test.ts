import test from "node:test"
import assert from "node:assert/strict"
import { checkPlayers, parseCsv, parsePastedRoster, parseTableRows } from "../../src/lib/merch/roster-import.ts"

test("tempelan WhatsApp dengan berbagai bentuk", () => {
  const r = parsePastedRoster(`Daftar tim:\n1. Budi 10 L\n2) Andi - 7 - M\n[12/03, 10.15] Rizki: Rizki Pratama no 9 size XL\nDoni (S) #11\n\n3XL Eko 5`)
  assert.deepEqual(r.players.map(p => [p.name, p.number, p.size]), [
    ["BUDI", "10", "L"], ["ANDI", "7", "M"], ["RIZKI PRATAMA", "9", "XL"], ["DONI", "11", "S"], ["EKO", "5", "3XL"],
  ])
})

test("tempelan dari Excel memakai tab", () => {
  const r = parsePastedRoster("Nama\tNo\tUkuran\nBudi\t10\tL\nAndi\t07\tXXL")
  assert.deepEqual(r.players, [{ name: "BUDI", number: "10", size: "L" }, { name: "ANDI", number: "7", size: "2XL" }])
})

test("CSV dengan judul kolom dan titik koma", () => {
  const rows = parseCsv('Nama;Nomor;Ukuran\n"Budi, S";10;l\nAndi;;M\n')
  const r = parseTableRows(rows)
  assert.deepEqual(r.players, [{ name: "BUDI S", number: "10", size: "L" }, { name: "ANDI", number: "", size: "M" }])
})

test("batas jumlah baris", () => {
  const text = Array.from({ length: 400 }, (_, i) => `P${i} ${i % 100} M`).join("\n")
  const r = parsePastedRoster(text)
  assert.equal(r.players.length, 150)
  assert.equal(r.truncated, true)
})

test("pemeriksaan: nomor ganda, ukuran kosong, nama panjang", () => {
  const { issues, count } = checkPlayers([
    { name: "BUDI", number: "10", size: "L" },
    { name: "ANDI", number: "10", size: "" },
    { name: "NAMA YANG SANGAT PANJANG SEKALI", number: "", size: "M" },
  ])
  assert.equal(issues[0].length, 1)
  assert.equal(issues[1].length, 2)
  assert.equal(issues[2].length, 1)
  assert.equal(count, 4)
})

test("tabel dengan judul di atas baris kolom, nomor teks dan angka", () => {
  const r = parseTableRows([
    ["DAFTAR TIM FUTSAL ABC", "", ""], ["", "", ""], ["No", "Nama Pemain", "Size"],
    ["007", "Budi", "L"], ["7", "Andi", "xxl"], ["'08", "Eko", "S"],
  ])
  assert.deepEqual(r.players, [
    { name: "BUDI", number: "7", size: "L" }, { name: "ANDI", number: "7", size: "2XL" }, { name: "EKO", number: "8", size: "S" },
  ])
})
