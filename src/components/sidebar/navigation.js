import {
  LuBookOpen,
  LuLayoutDashboard,
  LuLifeBuoy,
  LuListOrdered,
  LuMegaphone,
  LuPackagePlus,
  LuReceipt,
  LuServer,
  LuShoppingCart,
  LuUser,
  LuWallet,
} from "react-icons/lu";

/**
 * Kabinet menyusi — sidebar va topbar (joriy bo'lim nomi) shu ro'yxatdan foydalanadi.
 * `match` — qaysi URL'lar shu bandni faol qiladi (ichki sahifalar uchun).
 */
const navigation = [
  {
    group: "nav.group_overview",
    items: [
      { to: "/admin/default", label: "dashboard", icon: LuLayoutDashboard },
      { to: "/admin/services", label: "services", icon: LuServer, match: ["/admin/services", "/admin/order-services"] },
    ],
  },
  {
    group: "nav.group_orders",
    items: [
      { to: "/admin/order", label: "order", icon: LuPackagePlus },
      { to: "/admin/cart", label: "cart", icon: LuShoppingCart, badge: "cart" },
      { to: "/admin/my-orders", label: "my_orders", icon: LuListOrdered },
    ],
  },
  {
    group: "nav.group_billing",
    items: [
      { to: "/admin/invoices", label: "invoices", icon: LuReceipt, badge: "invoices" },
      { to: "/admin/payments", label: "payments", icon: LuWallet },
    ],
  },
  {
    group: "nav.group_help",
    items: [
      { to: "/admin/support/help", label: "support_help", icon: LuLifeBuoy },
      { to: "/admin/announcements", label: "announcements", icon: LuMegaphone },
      { to: "/admin/knowledge", label: "knowledge", icon: LuBookOpen },
    ],
  },
  {
    group: "nav.group_account",
    items: [{ to: "/admin/profile", label: "profile", icon: LuUser }],
  },
];

export const isItemActive = (item, pathname) =>
  (item.match || [item.to]).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

export const findActiveItem = (pathname) => {
  for (const section of navigation) {
    const item = section.items.find((it) => isItemActive(it, pathname));
    if (item) return item;
  }
  return null;
};

export default navigation;
