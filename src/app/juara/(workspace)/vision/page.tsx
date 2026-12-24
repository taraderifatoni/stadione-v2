import OwnerWizard from "@/components/juara/OwnerWizard"
import { Info } from "lucide-react"

export default function OwnerVisionPage() {
  return (
    <>
      <div className="ju-pagehead">
        <div>
          <h2>Visi Klub</h2>
          <p>Lima keputusan utama untuk menyusun rencana musim dan playbook resmi klub Anda.</p>
        </div>
      </div>
      <div className="ju-vision-layout">
        <OwnerWizard />
        <aside className="ju-card ju-vision-aside">
          <h3><Info size={16} aria-hidden="true" /> Panduan singkat</h3>
          <p className="ju-inline-note">
            Pilih setiap langkah sesuai target klub, lalu klik Simpan draf kapan saja untuk melanjutkan nanti.
            Setelah selesai, Buat Playbook akan menyusun ringkasan siap simpan dan siap unduh dalam format PDF rapat direksi.
          </p>
          <p className="ju-inline-note" style={{ marginTop: 14 }}>
            Perubahan pada draf tidak akan mengubah playbook yang sudah tersimpan di arsip klub.
          </p>
        </aside>
      </div>
    </>
  )
}
