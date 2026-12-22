import test from "node:test"
import assert from "node:assert/strict"
import { publisherOf, textArticleIssues, textArticleMode, textArticleHtml, type TextArticle, type TextSource } from "../src/lib/cms/text-article-policy.ts"

const A = "Timnas Indonesia menang 2-1 atas Vietnam di Stadion Gelora Bung Karno pada Sabtu malam. Gol penentu dicetak pada menit ke-88 setelah serangan balik cepat dari sisi kiri. Pelatih menyebut timnya bermain disiplin sepanjang pertandingan dan puas dengan respons pemain pengganti."
const B = "Kemenangan 2-1 itu membuat Indonesia memimpin klasemen grup. Pelatih berkata \"kami bermain dengan kepala dingin sampai peluit akhir\" dalam konferensi pers. Vietnam sempat unggul lebih dulu lewat gol di babak pertama sebelum disamakan."
const sources: TextSource[] = [
  { id: "s1", url: "https://www.antaranews.com/berita/1", text: A },
  { id: "s2", url: "https://olahraga.detik.com/x", text: B },
]
const good: TextArticle = {
  title: "Indonesia Balik Menang Lewat Gol Menit Akhir",
  dek: "Skuad Garuda mengalahkan Vietnam 2-1 dan naik ke puncak klasemen grup setelah laga ketat.",
  paragraphs: [
    { heading: "Hasil laga", text: "Indonesia mengalahkan Vietnam dengan skor 2-1 di Gelora Bung Karno. Gol kemenangan lahir pada menit ke-88 lewat serangan balik dari sisi kiri lapangan. Hasil ini menjaga tim tuan rumah tetap di jalur yang diharapkan sejak awal turnamen dan memberi bahan percaya diri untuk laga berikutnya yang sudah menunggu dalam beberapa hari ke depan.", source_ids: ["s1"] },
    { heading: "Jalannya pertandingan", text: "Vietnam lebih dulu memimpin di babak pertama sebelum Indonesia menyamakan kedudukan dan akhirnya berbalik unggul. Tim tamu sempat menekan di awal, tetapi pertahanan tuan rumah mulai rapat setelah jeda dan memaksa lawan bermain lebih lebar dari rencana semula. Pergantian pemain di sepertiga akhir laga ikut menambah tenaga di lini depan.", source_ids: ["s1", "s2"] },
    { heading: "Kata pelatih", text: "Pelatih mengatakan \"kami bermain dengan kepala dingin sampai peluit akhir\" setelah laga. Ia juga memuji disiplin pemain dan respons para pemain pengganti yang masuk pada menit-menit krusial. Kemenangan 2-1 itu membawa Indonesia memimpin klasemen grup untuk sementara, sambil menunggu hasil pertandingan lain pekan ini dan jadwal padat yang menanti.", source_ids: ["s2"] },
  ],
}
test("naskah sah lolos", () => assert.deepEqual(textArticleIssues(good, sources), []))
test("satu penerbit saja ditolak", () => {
  const one = sources.map((s) => ({ ...s, url: s.url.replace("olahraga.detik.com", "www.antaranews.com") }))
  assert.ok(textArticleIssues(good, one).some((e) => /dua sumber/.test(e)))
})
test("angka tanpa dasar sumber ditolak", () => {
  const bad = structuredClone(good); bad.paragraphs[0].text = bad.paragraphs[0].text.replace("2-1", "3-0")
  assert.ok(textArticleIssues(bad, sources).some((e) => /angka/.test(e)))
})
test("kutipan karangan ditolak", () => {
  const bad = structuredClone(good); bad.paragraphs[2].text = bad.paragraphs[2].text.replace("kami bermain dengan kepala dingin sampai peluit akhir", "ini kemenangan paling manis dalam hidup saya")
  assert.ok(textArticleIssues(bad, sources).some((e) => /kutipan/.test(e)))
})
test("salinan sumber ditolak", () => {
  const bad = structuredClone(good); bad.paragraphs[0].text = A + " " + A.slice(0, 120)
  assert.ok(textArticleIssues(bad, sources).some((e) => /mirip/.test(e)))
})
test("paragraf tanpa sumber ditolak", () => {
  const bad = structuredClone(good); bad.paragraphs[1].source_ids = []
  assert.ok(textArticleIssues(bad, sources).some((e) => /sumber yang valid/.test(e)))
})
test("publisher: subdomain dan .co.id", () => {
  assert.equal(publisherOf("https://www.detik.com/a"), "detik.com")
  assert.equal(publisherOf("https://olahraga.detik.com/a"), "detik.com")
  assert.equal(publisherOf("https://www.bola.co.id/a"), "bola.co.id")
})
test("mode default off", () => {
  assert.equal(textArticleMode({} as NodeJS.ProcessEnv), "off")
  assert.equal(textArticleMode({ CMS_TEXT_ARTICLES: "draft" } as unknown as NodeJS.ProcessEnv), "draft")
  assert.equal(textArticleMode({ CMS_TEXT_ARTICLES: "yes" } as unknown as NodeJS.ProcessEnv), "off")
})
test("html memuat daftar sumber dengan URL", () => {
  const html = textArticleHtml(good, sources)
  assert.match(html, /<h2>Sumber<\/h2>/); assert.match(html, /https:\/\/www\.antaranews\.com\/berita\/1/)
})
test("kutipan panjang verbatim tidak dianggap salinan", () => {
  const long = "kami bermain dengan kepala dingin sampai peluit akhir dalam konferensi pers setelah laga"
  const src: TextSource[] = [{ id: "s1", url: "https://a.com/1", text: A + " Pelatih berkata \"" + long + "\"." }, sources[1]]
  const art = structuredClone(good); art.paragraphs[2].text = "Pelatih berkata \"" + long + "\" setelah laga. " + art.paragraphs[2].text.split(". ").slice(1).join(". ")
  art.paragraphs[2].source_ids = ["s1"]
  assert.ok(!textArticleIssues(art, src).some((e) => /mirip|kutipan/.test(e)))
})
