/** POS adalah alat kasir staf dengan navigasinya sendiri: tanpa menu bawah publik. */
export default function PosLayout({ children }: { children: React.ReactNode }) {
  return <div data-no-app-nav style={{ display: "contents" }}>{children}</div>
}
