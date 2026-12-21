import { Home, Calendar, ShoppingBag, Dumbbell, GraduationCap, User } from "lucide-react"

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
  { id: "fitness", label: "Fitness", href: "/fitness", icon: Dumbbell },
  { id: "academy", label: "Akademi", href: "/academy", icon: GraduationCap, domain: "academy" },
  { id: "profile", label: "Profil", href: "/profile", icon: User },
]

export const MOBILE_TABS: AppNavItem[] = APP_NAV.filter((item) => item.id !== "fitness")

export function isNavActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}
