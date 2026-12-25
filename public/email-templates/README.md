# Templat email akun Stadione

File `*.html` dibuat oleh `node scripts/email/build-auth-templates.mjs` (jangan diedit tangan; ubah `src/lib/mail/layout.ts` atau skripnya). Subjek per jenis ada di `subjects.json`.

| Jenis email | File | Variabel auth server | Subjek (`GOTRUE_MAILER_SUBJECTS_*`) |
|---|---|---|---|
| Verifikasi pendaftaran | confirmation.html | `GOTRUE_MAILER_TEMPLATES_CONFIRMATION` | `..._SUBJECTS_CONFIRMATION` |
| Atur ulang kata sandi | recovery.html | `..._TEMPLATES_RECOVERY` | `..._SUBJECTS_RECOVERY` |
| Link masuk | magic_link.html | `..._TEMPLATES_MAGIC_LINK` | `..._SUBJECTS_MAGIC_LINK` |
| Ganti email | email_change.html | `..._TEMPLATES_EMAIL_CHANGE` | `..._SUBJECTS_EMAIL_CHANGE` |
| Undangan | invite.html | `..._TEMPLATES_INVITE` | `..._SUBJECTS_INVITE` |
| Kode konfirmasi | reauthentication.html | `..._TEMPLATES_REAUTHENTICATION` | `..._SUBJECTS_REAUTHENTICATION` |

Nilai templat berupa URL, mis. `https://stadione.pro/email-templates/confirmation.html`. File harus sudah live di stadione.pro sebelum variabel dinyalakan.
