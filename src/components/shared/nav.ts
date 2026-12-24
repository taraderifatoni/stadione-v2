import { Home, Calendar, ShoppingBag, Dumbbell, GraduationCap, Newspaper, User } from "lucide-react"

export type AppNavItem = {
  id: string
  label: string
  href: string
  icon: typeof Home
  /** Optional domain key used by BottomNav's existing domain filtering. */
  domain?: "booking" | "academy"
}

/** Primary app navigation. Mobile BottomNav picks from this list; desktop sidebar shows all items. */
export const APP_NAV: AppNavItem[] = [
  { id: "home", label: "Beranda", href: "/", icon: Home },
  { id: "booking", label: "Booking", href: "/booking", icon: Calendar, domain: "booking" },
  { id: "merch", label: "Merch", href: "/merch", icon: ShoppingBag },
  { id: "news", label: "Berita", href: "/news", icon: Newspaper },
  { id: "fitness", label: "Fitness", href: "/fitness", icon: Dumbbell },
  { id: "academy", label: "Akademi", href: "/academy", icon: GraduationCap, domain: "academy" },
  { id: "profile", label: "Profil", href: "/profile", icon: User },
]

/** Menu bawah di HP: lima ikon tetap. Akademi, Fitness, dan Jadi mitra ada di "Lainnya" (beranda) dan menu pil nama. */
const MOBILE_TAB_IDS = ["home", "booking", "merch", "news", "profile"]
export const MOBILE_TABS: AppNavItem[] = MOBILE_TAB_IDS.map((id) => APP_NAV.find((item) => item.id === id)!)

export function isNavActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}
