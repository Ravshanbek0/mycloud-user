import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { cartApi, dashboardApi, userApi } from "service/api";

/**
 * Kabinet "qobig'i" uchun umumiy ma'lumot: foydalanuvchi, balans, savatdagi elementlar soni,
 * to'lanmagan hisob-fakturalar. Sidebar va topbar shu yerdan o'qiydi.
 * Sahifa ma'lumotni o'zgartirsa (savatga qo'shish, to'lov), `refresh()` ni chaqiradi.
 */
const ShellContext = createContext({
  user: null,
  balance: null,
  currency: "UZS",
  cartCount: 0,
  unpaidInvoices: 0,
  refresh: () => {},
});

export const ShellProvider = ({ children }) => {
  const [state, setState] = useState({ user: null, balance: null, currency: "UZS", cartCount: 0, unpaidInvoices: 0 });

  const refresh = useCallback(async () => {
    const [summary, cart] = await Promise.allSettled([dashboardApi.summary(), cartApi.get()]);
    setState((prev) => ({
      ...prev,
      ...(summary.status === "fulfilled" && {
        balance: summary.value.data.balance,
        currency: summary.value.data.currency || "UZS",
        unpaidInvoices: summary.value.data.invoices?.unpaid || 0,
      }),
      ...(cart.status === "fulfilled" && { cartCount: cart.value.data.items_count || 0 }),
    }));
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await userApi.profile();
      setState((prev) => ({ ...prev, user: data }));
    } catch (e) {
      /* 401 bo'lsa API klienti o'zi kirish sahifasiga yuboradi */
    }
  }, []);

  useEffect(() => {
    refresh();
    refreshUser();
  }, [refresh, refreshUser]);

  return <ShellContext.Provider value={{ ...state, refresh, refreshUser }}>{children}</ShellContext.Provider>;
};

export const useShell = () => useContext(ShellContext);
