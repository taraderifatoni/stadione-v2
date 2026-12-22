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
  assert.match(html, /<h2>Sumber<\/h2>/); assert.match(html, /antaranews\.com\/berita\/1/)
})
test("kutipan panjang verbatim tidak dianggap salinan", () => {
  const long = "kami bermain dengan kepala dingin sampai peluit akhir dalam konferensi pers setelah laga"
  const src: TextSource[] = [{ id: "s1", url: "https://a.com/1", text: A + " Pelatih berkata \"" + long + "\"." }, sources[1]]
  const art = structuredClone(good); art.paragraphs[2].text = "Pelatih berkata \"" + long + "\" setelah laga. " + art.paragraphs[2].text.split(". ").slice(1).join(". ")
  art.paragraphs[2].source_ids = ["s1"]
  assert.ok(!textArticleIssues(art, src).some((e) => /mirip|kutipan/.test(e)))
})
import { independent, hasIndependentPair } from "../src/lib/cms/text-article-policy.ts"
const mk = (id: string, url: string, text: string): TextSource => ({ id, url, text })
const base = "Persib mengalahkan Persija dua gol tanpa balas dalam laga yang berlangsung ketat di Stadion Si Jalak Harupat pada Minggu sore dengan penonton memadati tribun sejak siang hari."
test("media yang mengutip media lain dihitung satu sumber", () => {
  const a = mk("s1", "https://www.antaranews.com/b/1", base)
  const b = mk("s2", "https://pontianakpost.jawapos.com/o/2", "Pelatih mengatakan sesuatu, dikutip dari Antara, Minggu. " + base.slice(0, 40))
  assert.equal(independent(a, b), false)
  assert.equal(hasIndependentPair([a, b]), false)
})
test("dua media menyalin teks yang sama dihitung satu sumber", () => {
  const a = mk("s1", "https://a.com/1", base + " Tambahan kalimat satu.")
  const b = mk("s2", "https://b.com/2", base + " Tambahan kalimat dua.")
  assert.equal(independent(a, b), false)
})
test("dua media dengan liputan sendiri independen", () => {
  const a = mk("s1", "https://a.com/1", base)
  const b = mk("s2", "https://b.com/2", "Skuad Maung Bandung menutup pekan dengan kemenangan meyakinkan atas rival abadinya, sementara tim tamu gagal menciptakan peluang berbahaya sepanjang babak kedua.")
  assert.equal(independent(a, b), true)
})
test("sumber resmi + media yang mengutipnya dengan liputan sendiri boleh", () => {
  const official = mk("s1", "https://www.kemenpora.go.id/d/1", "Menpora membuka kejuaraan nasional di Tangerang pada hari Senin dan meminta cabang baru dikembangkan menjadi industri olahraga yang mandiri.")
  const outlet = mk("s2", "https://www.antaranews.com/b/2", "Dikutip dari Kemenpora, Senin, pembukaan dilakukan di Tangerang. Pengurus besar federasi baru dideklarasikan bulan lalu dengan kepengurusan di puluhan provinsi dan sedang menyiapkan keanggotaan KONI.")
  assert.equal(independent(official, outlet), true)
})
test("media yang menyalin siaran resmi ditolak", () => {
  const official = mk("s1", "https://www.kemenpora.go.id/d/1", base)
  const outlet = mk("s2", "https://www.antaranews.com/b/2", "Dikutip dari Kemenpora. " + base)
  assert.equal(independent(official, outlet), false)
})
test("daftar sumber berupa tautan yang bisa diklik", () => {
  assert.match(textArticleHtml(good, sources), /<ul><li><a href="https:\/\/www\.antaranews\.com\/berita\/1" rel="noopener nofollow">/)
})
test("genre DEEP: minimal tiga sumber dan panjang 700+ kata", () => {
  assert.ok(textArticleIssues(good, sources, "DEEP").some((e) => /tiga sumber|700/.test(e)))
})
test("klaim sensitif satu sumber ditolak, dua independen atau resmi lolos", () => {
  const art = structuredClone(good); art.paragraphs[0].text = "Klub itu diduga melanggar aturan. " + art.paragraphs[0].text; art.paragraphs[0].source_ids = ["s1"]
  assert.ok(textArticleIssues(art, sources).some((e) => /sensitif/.test(e)))
  art.paragraphs[0].source_ids = ["s1", "s2"]
  assert.ok(!textArticleIssues(art, sources).some((e) => /sensitif/.test(e)))
})
test("bilangan dalam kata yang tidak ada di sumber ditolak", () => {
  const bad = structuredClone(good); bad.paragraphs[0].text += " Tim itu kebobolan sembilan gol."
  assert.ok(textArticleIssues(bad, sources).some((e) => /sembilan/.test(e)))
})
