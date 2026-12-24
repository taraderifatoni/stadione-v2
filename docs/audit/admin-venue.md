# Audit Admin Venue & Platform (`src/app/admin/**`)

Tanggal audit: 2026-12-24
Branch: `feat/pro/admin-rapi`
Target layar utama: HP 390px (pengelola venue) + desktop.

Keterangan tingkat temuan:
- **bikin-kapok**: bikin alur putus, tombol/tautan mati, crash, navigasi hilang di HP, atau kebocoran/error fatal.
- **mengganggu**: teks Inggris/sistem, tombol sentuh < 44px, input salah tipe, keadaan kosong/memuat membingungkan, header tidak konsisten.
- **kosmetik**: spasi/perataan minor, import tidak terpakai, format angka/tanggal kurang rapi.

---

## Ringkasan Per Halaman

### 1. `src/app/admin/layout.tsx`
- Baris 5–10 (`mengganggu`, **diperbaiki**): Layout hanya membungkus `backgroundColor`, tidak menyediakan header tunggal admin; tiap halaman akhirnya memasang `<TopBar />` sendiri-sendiri, `/admin/venue-applications` tidak punya header sama sekali, dan `TopBar` membuka `SideDrawer` halaman publik (bukan navigasi admin).

### 2. `src/app/admin/page.tsx`
- Baris 1–5 (ok): Langsung `redirect("/admin/dashboard")`. Tidak ada masalah UI.

### 3. `src/app/admin/dashboard/page.tsx`
- Baris 14 (`bikin-kapok`, **diperbaiki di sisi UI**): `fetch("/api/admin/dashboard").then(r => r.json()).then(setStats)` tidak mengecek `res.ok`; bila API mengembalikan `{ error }` (mis. 401/403), `stats.venueList.length` di baris 54 langsung crash (`TypeError`).
- Baris 14 (`bikin-kapok`, **tersisa — auth/peran**): `/admin/dashboard` langsung memanggil API khusus `platform_admin` tanpa mengarahkan pemilik/staf venue ke `/admin/w/[slug]`. Tidak diubah karena menyentuh alur auth/peran.
- Baris 31 (`mengganggu`, **diperbaiki**): `<TopBar title="Dashboard" sub="Platform Admin" />` — duplikasi header per halaman & label Inggris `"Platform Admin"`.
- Baris 42 (`mengganggu`, **diperbaiki**): Teks Inggris `"Quick Access"` dan hanya menampilkan 2 tautan (belum mencakup Pengajuan Venue, Booking, Member, Diskon, Pengaturan).
- Baris 54 (`mengganggu`, **diperbaiki**): Tidak ada keadaan kosong bila daftar venue kosong dan tidak ada indikator `"Memuat…"`.
- Baris 6 (`kosmetik`, **diperbaiki**): Import `DollarSign` tidak terpakai.

### 4. `src/app/admin/bookings/page.tsx`
- Baris 15–18 (`bikin-kapok`, **tersisa — auth/data**): Query langsung ke tabel `bookings` dari client tanpa penjagaan peran di halaman; dibiarkan sesuai aturan tidak menyentuh auth/data.
- Baris 25 (`mengganggu`, **diperbaiki**): `<TopBar>` dengan `"Platform Admin"` dan tombol kembali berupa `<ChevronLeft size={20} />` (bukan `<button>`, target sentuh < 44px).
- Baris 33 (`mengganggu`, **diperbaiki**): Teks Inggris `"Revenue"`.
- Baris 37 (`mengganggu`, **diperbaiki**): Tidak ada status `"Memuat…"` dan tidak ada keadaan kosong saat daftar booking kosong.
- Baris 45 (`mengganggu`, **diperbaiki**): Status mentah database berbahasa Inggris (`confirmed`, `pending`, `cancelled`, `expired`) ditampilkan langsung.
- Baris 38–46 (`kosmetik`, **diperbaiki**): Baris kartu rentan berdesakan di lebar 390px karena tidak ada `gap` dan `minWidth: 0`.
- Baris 6 (`kosmetik`, **diperbaiki**): Import `Calendar` tidak terpakai.

### 5. `src/app/admin/members/page.tsx`
- Baris 15–18 (`mengganggu`, **tersisa — auth/data**): Query langsung ke tabel `members` dari client tanpa penjagaan peran; dibiarkan sesuai aturan.
- Baris 23 (`mengganggu`, **diperbaiki**): `<TopBar>` dengan `"Platform Admin"` dan ikon kembali < 44px.
- Baris 26–27 (`mengganggu`, **diperbaiki**): Tidak ada indikator `"Memuat…"` (menampilkan `"0 member"` saat memuat) dan keadaan kosong belum punya kalimat ajakan.
- Baris 32 & 34 (`mengganggu`, **diperbaiki**): Singkatan Inggris `"Exp "` dan status mentah `{m.status}` (`active`, `expired`).
- Baris 6 (`kosmetik`, **diperbaiki**): Import `Users` dan `Search` tidak terpakai.

### 6. `src/app/admin/staff/page.tsx`
- Baris 16–18 (`bikin-kapok`, **tersisa — auth/data**): Query `supabase.from("venue_roles").select("*, auth_users:user_id(...)")` mencoba join ke `auth.users` yang tidak diekspos PostgREST sehingga query gagal diam-diam dan daftar staf selalu kosong. Dicatat saja karena menyentuh data/auth.
- Baris 23 (`mengganggu`, **diperbaiki**): `<TopBar>` dengan `"Platform Admin"`, kata `"Staff"` (baku: `"Staf"`), ikon kembali < 44px.
- Baris 25 (`mengganggu`, **diperbaiki**): Tidak ada indikator `"Memuat…"` dan keadaan kosong tanpa keterangan/ajakan.
- Baris 27 (`mengganggu`, **diperbaiki**): `key={s.user_id}` tidak unik jika 1 pengguna punya peran di lebih dari 1 venue.
- Baris 32 (`mengganggu`, **diperbaiki**): Peran mentah Inggris (`owner`, `manager`, `staff`).
- Baris 6 (`kosmetik`, **diperbaiki**): Import `Users` tidak terpakai.

### 7. `src/app/admin/settings/page.tsx`
- Baris 18 (`bikin-kapok`, **diperbaiki di sisi UI**): Tidak mengecek `res.ok` / `Array.isArray`; respons error `{ error }` membuat `announcements.map` crash.
- Baris 33 (`mengganggu`, **diperbaiki**): Tombol tambah berupa `<Plus size={18} />` di `TopBar` tanpa `<button>` dan < 44px; juga tidak ada label pada input form.
- Baris 51 (`mengganggu`, **diperbaiki**): Tidak ada indikator `"Memuat…"` maupun keadaan kosong saat belum ada pengumuman.
- Baris 6 (`kosmetik`, **diperbaiki**): Import `Trash2` tidak terpakai (fitur hapus pengumuman belum tersedia di API — dicatat sebagai sisa).

### 8. `src/app/admin/reports/page.tsx`
- Baris 11–18 (`bikin-kapok`, **tersisa — kredensial/auth/pembayaran/data**): URL produksi `https://api.stadione.pro/rest/v1/...` dan Supabase anon key di-hardcode langsung di file client, serta mengambil `payment_records` tanpa sesi terautentikasi. Tidak diubah karena menyentuh kredensial/data/pembayaran.
- Baris 19–24 (`bikin-kapok`, **diperbaiki di sisi UI**): `pay.reduce(...)` crash jika respons bukan array (mis. 401/403).
- Baris 35 (`mengganggu`, **diperbaiki di sisi UI, dicatat sebagai sisa data**): Kartu `"Pertumbuhan"` memakai angka fiktif hardcoded `"+12%"`. Diubah tampilannya menjadi `"Belum tersedia"` agar tidak menyesatkan pengelola; perhitungan pertumbuhan nyata dicatat sebagai sisa data.
- Baris 33 & 42 (`mengganggu`, **diperbaiki**): Teks Inggris `"Revenue"` dan `"Top venue"`, tidak ada indikator `"Memuat…"` atau keadaan kosong.
- Baris 6 (`kosmetik`, **diperbaiki**): Import `Activity` tidak terpakai.

### 9. `src/app/admin/discounts/page.tsx`
- Baris 17 (`bikin-kapok`, **diperbaiki di sisi UI**): Tidak mengecek `res.ok` / `Array.isArray`; respons error menyebabkan `discounts.map` crash.
- Baris 35 (`mengganggu`, **diperbaiki**): Ikon `<Plus size={18} />` non-tombol < 44px di `TopBar`.
- Baris 39–47 (`mengganggu`, **diperbaiki**): Input form tanpa `<label>`, tanpa batas `min`/`max` (persen 1–100, hari >= 1), tanpa penanganan `NaN` atau status sedang menyimpan, tombol < 44px.
- Baris 51 (`mengganggu`, **diperbaiki**): Tidak ada indikator `"Memuat…"` dan keadaan kosong saat belum ada kode promo.
- Baris 20–29 (`mengganggu`, **tersisa — pembayaran/data**): Belum ada toggle aktif/nonaktif, edit, atau batas pemakaian pada form/API diskon.

### 10. `src/app/admin/fees/page.tsx`
- Baris 16 (`bikin-kapok`, **diperbaiki di sisi UI**): Tidak mengecek `res.ok` / `Array.isArray`; respons error menyebabkan `fees.map` crash. State `loading` di baris 12 juga tidak pernah ditampilkan.
- Baris 20–24 (`mengganggu`, **tersisa — pembayaran/data**): Menyimpan konfigurasi komisi baru selalu `INSERT` baris baru `is_active: true` tanpa menonaktifkan konfigurasi lama. Dicatat saja karena menyentuh pembayaran/data.
- Baris 31 & 27 (`mengganggu`, **diperbaiki**): Teks Inggris `"Fee platform"` dan `"Fee disimpan"`.
- Baris 37–38 (`mengganggu`, **diperbaiki**): Input komisi tanpa `min`/`max`/`step` dan tombol simpan hanya ikon `<Save size={16} />` tanpa label & < 44px.
- Baris 43 (`mengganggu`, **diperbaiki**): Tidak ada keadaan kosong saat konfigurasi belum ada.

### 11. `src/app/admin/academy/page.tsx`
- Baris 15–17 (`mengganggu`, **tersisa — auth/data**): Query langsung ke `academies` dari client tanpa penjagaan peran; dibiarkan sesuai aturan.
- Baris 22 (`mengganggu`, **diperbaiki**): `<TopBar>` dengan `"Platform Admin"` dan ikon kembali < 44px.
- Baris 24 (`mengganggu`, **diperbaiki**): Tidak ada indikator `"Memuat…"`, keadaan kosong tanpa kalimat ajakan.
- Baris 26–29 (`mengganggu`, **diperbaiki**): Kartu memakai `div onClick` (bukan `<Link>`) dan mencampur teks Inggris `"{name} Academy"`.

### 12. `src/app/admin/venues/page.tsx`
- Baris 17–20 (`bikin-kapok`, **tersisa — kredensial/auth/data**): Hardcode URL `https://api.stadione.pro/rest/v1/venues` dan Supabase anon key di client. Tidak diubah karena menyentuh kredensial/data.
- Baris 23 (`bikin-kapok`, **diperbaiki**): Tombol `<Plus size={20} />` di `TopBar` adalah **tombol mati** (tidak punya `onClick` maupun tautan). Diubah menjadi tautan nyata ke `/admin/venue-applications`.
- Baris 27 (`bikin-kapok`, **diperbaiki**): Kolom pencarian `<input placeholder="Cari venue..." />` adalah **input mati** (tidak punya `value` dan `onChange`). Diperbaiki dengan filter pencarian client-side.
- Baris 31 (`bikin-kapok`, **diperbaiki**): Tidak ada state `loading`; jika hasil venue kosong, layar menampilkan `"Memuat venue..."` selamanya.
- Baris 34–35 (`mengganggu`, **diperbaiki**): Kartu memakai `div onClick` (bukan `<Link>`), dan fallback kota memaksa `"Yogyakarta"` padahal venue bisa di kota lain.
- Baris 39 (`mengganggu`, **diperbaiki**): `JSON.parse(v.active_domains)` tanpa `try/catch` rawan crash bila format tidak valid, dan label domain tampil dalam bahasa Inggris (`booking`, `academy`).

### 13. `src/app/admin/users/page.tsx`
- Baris 13–16 (`bikin-kapok`, **tersisa — kredensial/auth/data**): Hardcode URL `https://api.stadione.pro/rest/v1/venue_roles` dan Supabase anon key di client; juga hanya menampilkan UUID terpotong karena tidak ada join nama/email aman. Tidak diubah karena menyentuh kredensial/auth/data.
- Baris 17 (`bikin-kapok`, **diperbaiki di sisi UI**): Crash jika respons bukan array (`data.forEach is not a function`).
- Baris 33–40 (`mengganggu`, **diperbaiki**): Teks `"..."` saat memuat, kata Inggris `"role"`, peran mentah `{r.role}`, dan tidak ada keadaan kosong.

### 14. `src/app/admin/venue-applications/page.tsx`
- Baris 35–53 (`bikin-kapok`, **diperbaiki**): Tidak punya header/navigasi admin, memakai `<button>` mentah tanpa styling (kontras buruk & tinggi < 44px di HP 390px), tidak ada state `loading` (sempat berkedip `"Belum ada pengajuan."`), tidak ada state `busy` saat menyetujui/menolak (rawan klik ganda), dan status tampil dalam bahasa Inggris (`pending`, `approved`, `rejected`).

### 15. `src/app/admin/platform/page.tsx`
- Baris 19–22 (`mengganggu`, **tersisa — auth/data**): Query tabel `bookings` dipanggil 2 kali untuk hal serupa dan dijalankan langsung dari client tanpa penjagaan peran. Dicatat saja.
- Baris 33, 38, 40 (`mengganggu`, **diperbaiki**): Teks Inggris `"Platform Admin"`, `"Super Admin"`, `"User"`, `"Revenue"`.
- Baris 40 (`kosmetik`, **diperbaiki**): Format `Rp ${(stats.revenue / 1000).toFixed(0)}rb` menjadi janggal untuk nominal besar (`Rp 1500rb`) atau kecil (`Rp 1rb`).
- Baris 52 (`mengganggu`, **diperbaiki**): Tidak ada keadaan kosong saat daftar venue aktif kosong.

### 16. `src/app/admin/w/[slug]/layout.tsx`
- Baris 106 (`bikin-kapok`, **diperbaiki**): Sidebar `<aside className="w-48 hidden md:block">` hilang total di HP 390px, sedangkan `TopBar` mengganti tombol menu dengan `<ChevronLeft>` ke `/admin/venues`. Akibatnya pengelola venue di HP **tidak punya navigasi** antar menu ruang kerja (Dashboard, Booking, Member, Staf, Akademi, Laporan, Pengaturan). Diperbaiki dengan header tunggal + laci menu mobile + strip tab cepat mobile yang bisa digeser horizontal.
- Baris 82 (`mengganggu`, **diperbaiki**): Memakai emoji `🔒` sebagai ikon; diganti ikon Lucide `<Lock />`.
- Baris 76–77 (`mengganggu`, **diperbaiki**): Layar hitam polos saat `loading`, dan pesan `"Venue tidak ditemukan"` tidak menyediakan tombol kembali.
- Baris 94, 99 (`mengganggu`, **diperbaiki**): Teks `"Staff"` dan peran mentah Inggris `{role}` (serta kosong saat `platformAdmin` tanpa peran venue).
- Baris 104, 113 (`mengganggu`, **diperbaiki**): Tombol kembali, tombol keluar di header, dan item keluar di sidebar bukan `<button>` semantik serta target sentuh < 44px; menu aktif tidak ditandai.
- Baris 10 (`kosmetik`, **diperbaiki**): Import `Menu`, `Building2` tidak terpakai.
- Baris 37–72 (`mengganggu`, **tersisa — auth/peran**): Pengecekan peran dilakukan client-side setelah mount, dan halaman anak mengambil data langsung lewat Supabase client tanpa menunggu konteks peran. Dicatat saja.

### 17. `src/app/admin/w/[slug]/page.tsx` (Dashboard Venue)
- Baris 50–55 (`bikin-kapok`, **diperbaiki**): Tautan `"Aksi cepat"` memakai `href` relatif (`"bookings"`, `"members"`, `"academy"`, `"reports"`). Di URL `/admin/w/[slug]`, tautan tersebut mengarah ke `/admin/w/bookings` (salah route → `"Venue tidak ditemukan"`). Diperbaiki menjadi `/admin/w/${slug}/...` dan dilengkapi tautan ke Staf & Pengaturan.
- Baris 44–45 (`mengganggu`, **diperbaiki**): Teks Inggris `"Revenue shift"`, placeholder `"..."` saat memuat, format angka `rb` kasar.
- Baris 20 (`mengganggu`, **tersisa — data**): Label `"Booking hari ini"` memakai query `.gte("booking_date", today)` yang sebenarnya menghitung hari ini dan mendatang; label disesuaikan menjadi `"Booking aktif"` dan dicatat agar query dapat diperjelas bila perlu.

### 18. `src/app/admin/w/[slug]/bookings/page.tsx`
- Baris 15–21 (`mengganggu`, **diperbaiki**): Tidak ada state `loading` sehingga sempat menampilkan `"Belum ada booking"` sebelum data selesai dimuat.
- Baris 31 & 42 (`mengganggu`, **diperbaiki**): Label Inggris `"Pending"` dan `StatusBadge` publik masih menampilkan `"Pending"` / `"Expired"`. Diganti `AdminStatusBadge` berbahasa Indonesia.
- Baris 37 (`mengganggu`, **diperbaiki**): Keadaan kosong belum punya penjelasan/ajakan.
- Baris 40 (`kosmetik`, **diperbaiki**): Jam tampil lengkap dengan detik (`09:00:00 - 11:00:00`) dan tanggal mentah ISO.
- Baris 12 (`kosmetik`, **diperbaiki**): State `venue` tidak terpakai.
- Baris 18 (`mengganggu`, **tersisa — data**): Hanya mengambil 20 booking terbaru sehingga penghitung kartu atas hanya menghitung dari 20 baris tersebut, dan belum ada filter tanggal/status atau aksi ubah status booking. Dicatat saja.

### 19. `src/app/admin/w/[slug]/members/page.tsx`
- Baris 43 & 90 (`bikin-kapok`, **diperbaiki**): Form paket membership meminta input teks sistem `"Benefits (JSON)"` dan langsung memanggil `JSON.parse(form.benefits)` tanpa pengaman — bila pengelola mengetik teks biasa, halaman langsung crash! Diganti textarea ramah `"Keuntungan paket (satu per baris)"` dengan parser aman.
- Baris 83–85 (`mengganggu`, **diperbaiki**): `"Tier (1-5)"` berupa input angka bebas (seharusnya dropdown terbatas 1–5) dan label Inggris `"Billing"`.
- Baris 137–138, 159–160 (`bikin-kapok`, **diperbaiki**): Tombol edit & hapus hanya `padding: 6` (< 44px) dan tombol hapus langsung menghapus tanpa konfirmasi (sangat rawan salah sentuh di HP 390px!).
- Baris 22–34 (`mengganggu`, **diperbaiki**): Tidak ada state `loading` (sempat berkedip `"Belum ada member"`).
- Baris 69 (`mengganggu`, **diperbaiki**): Tombol tab di HP 390px belum `minHeight: 44` dan ikon tidak disejajarkan dengan flex.
- Baris 119–121 (`mengganggu`, **diperbaiki**): Singkatan `"Exp "` dan status mentah `{m.status}`.
- Baris 115, 130, 152 (`mengganggu`, **diperbaiki**): Keadaan kosong belum punya keterangan & tombol ajakan.

### 20. `src/app/admin/w/[slug]/staff/page.tsx`
- Baris 28–36 (`bikin-kapok`, **tersisa — auth/data**): Melakukan fetch ke `${NEXT_PUBLIC_SUPABASE_URL}/rest/v1/auth/users` yang tidak diekspos PostgREST, sehingga nama/email staf gagal diambil dan selalu jatuh ke teks fallback `"User"`. Dicatat saja karena menyentuh auth/data.
- Baris 45–49 (`mengganggu`, **diperbaiki di sisi UI**): `handleInvite` tidak memeriksa `res.ok` / `data.error` sehingga selalu mengaku `"Undangan dikirim"` meski API gagal.
- Baris 61, 67, 69 (`mengganggu`, **diperbaiki**): Teks Inggris `"User"`, `"staff"`, peran mentah `{s.role}`, tidak ada indikator `"Memuat…"`.
- Baris 78–86 (`mengganggu`, **diperbaiki**): Input email tidak memakai `type="email"`, tidak punya `<label>`, tombol tutup `<X size={16} />` bukan `<button>` dan < 44px.

### 21. `src/app/admin/w/[slug]/settings/page.tsx`
- Baris 53, 59, 63, 66–69 (`mengganggu`, **diperbaiki**): Teks Inggris `"Role Anda"`, `"Role"`, `"Undang Staff"`, `"Staff"`, `"Manager"`, placeholder `"staff@example.com"`, peran mentah `{ctx.role}`.
- Baris 49–53 (`kosmetik`, **diperbaiki**): Baris info venue tidak punya `gap` sehingga teks panjang di HP 390px bisa menempel ke label.
- Baris 7 (`kosmetik`, **diperbaiki**): Import `Share2` tidak terpakai.
- Umum (`mengganggu`, **tersisa — data**): Informasi venue masih hanya-baca (belum ada form ubah profil venue/jam buka), dan form undang staf duplikat dengan halaman `/staff`. Dicatat saja.

### 22. `src/app/admin/w/[slug]/reports/page.tsx`
- Baris 15–24 (`mengganggu`, **diperbaiki**): Tidak ada state `loading`.
- Baris 38 & 51 (`mengganggu`, **diperbaiki**): Teks Inggris `"Revenue Booking"`, status mentah `{b.status}` (dengan warna merah untuk semua status selain `confirmed`, termasuk `pending`!).
- Baris 43 (`mengganggu`, **diperbaiki**): Keadaan kosong belum punya penjelasan/ajakan.
- Baris 7, 13, 28 (`kosmetik`, **diperbaiki**): Import `Calendar`, `DollarSign` serta variabel `shifts` dan `confirmedBookings` tidak terpakai (data shift belum ditampilkan — dicatat sebagai sisa).

### 23. `src/app/admin/w/[slug]/academy/page.tsx`
- Baris 22–34 & 83 (`bikin-kapok`, **diperbaiki**): Tidak ada state `loading`! Saat data akademi masih dimuat, layar langsung menampilkan `"Belum ada akademi"` + tombol `"Buat Akademi"` — pengelola bisa tak sengaja membuat akademi ganda.
- Baris 92, 101, 106, 151 (`mengganggu`, **diperbaiki**): Teks Inggris `"Coach"` (diubah ke `"Pelatih"`).
- Baris 117–118, 130–131 (`bikin-kapok`, **diperbaiki**): Tombol edit & hapus hanya `padding: 6` (< 44px) dan hapus langsung eksekusi tanpa konfirmasi.
- Baris 144–145 (`mengganggu`, **diperbaiki**): Tautan `"Raport"` memakai tag `<a href>` (seharusnya `<Link>`), ejaan `"Raport"` → `"Rapor"`, tinggi < 44px, dan status mentah `{s.status}`.
- Baris 168 (`mengganggu`, **diperbaiki**): Input `"Kontak"` pelatih tidak memakai `type="tel"`.
- Baris 85 (`kosmetik`, **diperbaiki**): Ikon `GraduationCap` pada keadaan kosong belum dipusatkan (`display: block; margin: 0 auto`).

### 24. `src/app/admin/w/[slug]/academy/report/page.tsx`
- Baris 14, 24–35 (`mengganggu`, **diperbaiki**): Tidak menangani kondisi `?student=` kosong (tetap memanggil API dengan `studentId=` kosong dan menampilkan judul `"Raport "` kosong).
- Baris 52–53, 67–68 (`mengganggu`, **diperbaiki**): Tombol `"Kembali"` < 44px, ejaan `"Raport"` → `"Rapor"`, tidak ada indikator sedang memuat rapor, tombol simpan/terbitkan perlu `minHeight: 44`.

### 25. `src/app/admin/cms/**` (Catatan Isolasi Header)
- `src/app/admin/cms/page.tsx` + `content-workspace.tsx` memiliki header editorial tunggal sendiri (`Stadione Sports Desk`). `src/app/admin/layout.tsx` mendeteksi rute `/admin/cms` (dan `/cms` pada subdomain `admin.stadione.pro`) agar tidak memunculkan header dobel. Kode CMS tidak diubah karena di luar ruang lingkup admin venue.

---

## Ringkasan Perbaikan & Pekerjaan Tersisa

### Yang Diperbaiki di Branch Ini
1. **Header tunggal & navigasi HP 390px**:
   - `src/components/admin/AdminShell.tsx` dipasang di `src/app/admin/layout.tsx` untuk seluruh halaman admin platform (termasuk `/admin/venue-applications`), dan otomatis dilewati pada `/admin/w/*` serta `/admin/cms` (mendukung akses path langsung maupun rewrite subdomain `admin.stadione.pro`).
   - `src/app/admin/w/[slug]/layout.tsx` memiliki satu header ruang kerja venue + laci menu mobile + strip tab cepat mobile + sidebar desktop dengan penanda halaman aktif.
2. **Teks Indonesia & tanpa emoji/teks sistem**:
   - Emoji `🔒` diganti ikon Lucide `<Lock />`.
   - Seluruh label Inggris (`Quick Access`, `Revenue`, `Platform Admin`, `Super Admin`, `Pending`, `Expired`, `Coach`, `Staff`, `Role`, `Billing`, `Fee platform`, `Exp`, `User`) dan teks sistem (`Benefits (JSON)`, status/peran mentah DB) diterjemahkan melalui fungsi murni di `src/components/admin/admin-helpers.ts`.
3. **Tautan & kontrol mati diperbaiki**:
   - Tautan relatif rusak di dashboard venue (`/admin/w/[slug]/page.tsx`) diperbaiki menjadi `/admin/w/${slug}/...`.
   - Ikon `+` mati dan input `"Cari venue..."` mati di `/admin/venues` diperbaiki.
   - Semua tombol sentuh, tab, dan input memakai minimal tinggi `44px`; tombol hapus paket/program/pelatih diberi dialog konfirmasi; form memakai tipe input yang benar (`email`, `tel`, `number`) dan dropdown untuk pilihan terbatas (`Tier 1–5`, periode tagihan, peran).
4. **Keadaan memuat, kosong, dan galat aman**:
   - Seluruh halaman memiliki state `"Memuat…"` yang jelas (mencegah kedipan `"Belum ada akademi"` atau `"Memuat venue..."` selamanya), keadaan kosong berisi kalimat + ajakan, serta penjagaan defensif terhadap respons non-array agar tidak crash.
5. **Tes otomatis**:
   - Ditambahkan tes `node:test` di `tests/admin/admin-helpers.test.ts` untuk seluruh fungsi murni helper admin.

### Yang Tersisa (Tidak Diubah — Menyentuh Auth, Peran, Pembayaran, Kredensial, atau Data)
1. **Kredensial & URL produksi hardcoded di client** (`bikin-kapok`): `src/app/admin/reports/page.tsx`, `src/app/admin/venues/page.tsx`, dan `src/app/admin/users/page.tsx` masih memuat `apikey` anon dan URL `https://api.stadione.pro/rest/v1/...` langsung di komponen client. Perlu dipindah ke route handler server `/api/admin/*` terautentikasi dengan `requirePlatformAdmin()`.
2. **Join `auth.users` yang gagal di PostgREST** (`bikin-kapok`): `src/app/admin/staff/page.tsx` dan `src/app/admin/w/[slug]/staff/page.tsx` tidak bisa membaca nama/email dari `auth.users` via client REST. Perlu endpoint server `/api/admin/staff` (pakai service role + verifikasi peran).
3. **Penjagaan peran & pengalihan `/admin/dashboard`** (`bikin-kapok`): Pemilik/staf venue yang masuk ke `/admin` diarahkan ke `/admin/dashboard` yang memanggil API khusus `platform_admin`. Idealnya halaman ini mengalihkan pengelola venue ke `/admin/w/[slug]` mereka, dan halaman `/admin/bookings`, `/admin/members`, `/admin/staff`, `/admin/academy`, `/admin/platform` perlu guard peran server-side.
4. **Data pertumbuhan di laporan platform & batas 20 baris di booking venue** (`mengganggu`): Metrik pertumbuhan di `/admin/reports` sebelumnya hardcoded `"+12%"` (kini tampil `"Belum tersedia"` sampai query perbandingan periode dibuat); penghitung di `/admin/w/[slug]/bookings` masih menghitung dari `.limit(20)` dan label `"Booking aktif"` di dashboard venue memakai `.gte("booking_date", today)`.
5. **Konfigurasi pembayaran/diskon/pengaturan lanjutan** (`mengganggu`): `/admin/fees` menambah baris aktif baru tanpa menonaktifkan baris lama; `/admin/discounts` belum punya edit/nonaktifkan; `/admin/settings` belum punya hapus pengumuman; `/admin/w/[slug]/settings` belum menyediakan form ubah profil venue; `/admin/w/[slug]/reports` sudah mengambil `shifts` tetapi belum merender rekap shift.


## Tindak lanjut (24 Des 2026, Claude)
- Alamat API dan kunci publik yang tertulis di kode admin dihapus. Halaman Laporan, Venue, dan Pengguna kini membaca lewat `/api/admin/platform-data` (hanya platform_admin, memakai klien server).
- Daftar staf kosong diperbaiki: `/api/admin/venue-staff?slug=` (hanya platform_admin atau owner/manager venue itu) dan daftar staf platform lewat `platform-data?kind=roles`. Tanpa perubahan database, hak akses tidak dilonggarkan.
- Pengelola venue yang membuka `/admin/dashboard` kini dialihkan ke `/admin/w/<slug>` lewat `/api/admin/my-venues` (hanya peran milik sendiri).
- Tersisa (butuh fitur baru, bukan celah): metrik pertumbuhan, nonaktifkan fees/discounts, hapus di settings, ubah profil venue, detail shift.
