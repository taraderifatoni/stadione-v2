/**
 * Daftar langkah setelah pendaftaran mitra disetujui (venue dan vendor Merch).
 * Fungsi murni: menerima fakta dari database, mengembalikan langkah dan kemajuan.
 */
export interface SetupStep {
  key: string
  title: string
  hint: string
  done: boolean
  /** Tautan ke tempat langkah ini dikerjakan. Kosong bila otomatis. */
  href?: string
  cta?: string
}

export interface SetupProgress {
  steps: SetupStep[]
  doneCount: number
  total: number
  percent: number
  /** Langkah pertama yang belum selesai. */
  next: SetupStep | null
  complete: boolean
}

function summarize(steps: SetupStep[]): SetupProgress {
  const doneCount = steps.filter((s) => s.done).length
  return {
    steps,
    doneCount,
    total: steps.length,
    percent: Math.round((doneCount / steps.length) * 100),
    next: steps.find((s) => !s.done) ?? null,
    complete: doneCount === steps.length,
  }
}

export interface VenueFacts {
  slug: string
  hasHours: boolean
  courtCount: number
  hasRealPrice: boolean
  bookable: boolean
  bookingCount: number
}

export function buildVenueChecklist(f: VenueFacts): SetupProgress {
  const base = `/admin/w/${encodeURIComponent(f.slug)}`
  return summarize([
    { key: "approved", title: "Pendaftaran disetujui", hint: "Akun kamu sudah jadi pengelola venue.", done: true },
    {
      key: "hours", title: "Atur jam buka", hint: "Pemain perlu tahu kapan lapanganmu buka.",
      done: f.hasHours, href: `${base}/courts`, cta: "Atur jam buka",
    },
    {
      key: "court", title: "Tambah lapangan pertama", hint: "Satu lapangan sudah cukup untuk mulai.",
      done: f.courtCount > 0, href: `${base}/courts`, cta: "Tambah lapangan",
    },
    {
      key: "price", title: "Pilih harga per jam", hint: "Harga hari biasa dan akhir pekan.",
      done: f.hasRealPrice, href: `${base}/courts`, cta: "Atur harga",
    },
    {
      key: "live", title: "Venue tayang dan bisa dipesan", hint: "Otomatis aktif setelah lapangan dan harga siap.",
      done: f.bookable,
    },
    {
      key: "first", title: "Terima booking pertama", hint: "Bagikan tautan venue ke pelanggan dan komunitasmu.",
      done: f.bookingCount > 0, href: `/venue/${encodeURIComponent(f.slug)}`, cta: "Lihat halaman venue",
    },
  ])
}

export interface VendorFacts {
  status: string
  serviceCount: number
  slotCount: number
  orderCount: number
}

export function buildVendorChecklist(f: VendorFacts): SetupProgress {
  const submitted = ["pending", "verified"].includes(f.status)
  return summarize([
    { key: "registered", title: "Vendor terdaftar", hint: "Profil produksimu sudah tersimpan.", done: true },
    {
      key: "service", title: "Tambah layanan produksi", hint: "Jenis produk, bahan, dan harga produksi.",
      done: f.serviceCount > 0, cta: "Buka tab Layanan",
    },
    {
      key: "capacity", title: "Buka kapasitas produksi", hint: "Tanggal dan jumlah yang sanggup kamu kerjakan.",
      done: f.slotCount > 0, cta: "Buka tab Kapasitas",
    },
    {
      key: "submit", title: "Ajukan verifikasi", hint: "Tim Stadione memeriksa profil dan layananmu.",
      done: submitted, cta: "Ajukan verifikasi",
    },
    { key: "verified", title: "Terverifikasi", hint: "Setelah ini kamu bisa menerima penawaran pesanan.", done: f.status === "verified" },
    {
      key: "first", title: "Terima pesanan pertama", hint: "Kirim penawaran ke tim yang mencari pembuat jersey.",
      done: f.orderCount > 0, cta: "Buka tab Penawaran",
    },
  ])
}

/** Alasan penolakan pendaftaran venue yang bisa dipilih admin. Kunci disimpan, teks ditampilkan ke pendaftar. */
export const REJECT_REASONS: Record<string, string> = {
  data_incomplete: "Data venue belum lengkap. Kirim ulang dengan nomor WhatsApp dan alamat yang jelas.",
  not_reachable: "Kami belum berhasil menghubungi nomor WhatsApp yang kamu isi.",
  out_of_scope: "Venue belum sesuai dengan jenis olahraga yang kami layani saat ini.",
  duplicate: "Venue ini sudah terdaftar. Hubungi pengelola awalnya atau tim kami.",
}
