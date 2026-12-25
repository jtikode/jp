import { Sun, CalendarDays, Store, IndianRupee, PhoneForwarded, Map, Repeat, ClipboardList, ShoppingBag, TrendingUp, MapPinned, Tags, Gift } from "lucide-react";

// Page 3 ("More"): every salesman screen that isn't Home or Near Expiry.
export const MORE_LINKS = [
  { href: "/team/order", key: null, label: "Take Order", icon: ShoppingBag },
  { href: "/team/salesman/gift-calendars", key: null, label: "Give Calendars", icon: Gift },
  { href: "/team/salesman/performance", key: null, label: "My Performance", icon: TrendingUp, MapPinned, Tags },
  { href: "/team/salesman/my-day", key: "nav_my_day", label: "My Day", icon: Sun },
  { href: "/team/salesman/stores", key: "nav_stores", label: "Stores", icon: Store },
  { href: "/team/outstanding", key: "nav_outstanding", label: "Outstanding search", icon: IndianRupee },
  { href: "/team/salesman/credit-map", key: null, label: "Credit Map", icon: MapPinned },
  { href: "/team/visits", key: null, label: "Visit Tags", icon: Tags },
  { href: "/team/followups", key: null, label: "Follow-up", icon: PhoneForwarded },
  { href: "/team/salesman/calendar", key: "nav_calendar", label: "Calendar", icon: CalendarDays },
  { href: "/team/salesman/tour-plan", key: "nav_tour_plan", label: "Tour Plan", icon: Map },
  { href: "/team/salesman/regular-items", key: "nav_regular_items", label: "Regular Items", icon: Repeat },
  { href: "/team/board", key: null, label: "Task Board", icon: ClipboardList },
] as const;
