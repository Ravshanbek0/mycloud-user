import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "theme";
const EVENT = "mycloud:theme";

const readTheme = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

/**
 * Yorug'/qorong'i mavzu. Tanlov localStorage'da saqlanadi; birinchi tashrifda tizim sozlamasi olinadi
 * (public/index.html dagi skript sahifa chizilishidan oldin qo'llaydi).
 */
export default function useTheme() {
  const [theme, setTheme] = useState(readTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#020617" : "#f8fafc");
  }, [theme]);

  // Bir nechta komponent (toggle, toast konteyneri) bir xil mavzuni ko'rishi uchun sinxronlash
  useEffect(() => {
    const onChange = (e) => setTheme(e.detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);

  const toggle = useCallback(() => {
    const next = readTheme() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {
      /* private rejim — saqlamasdan davom etamiz */
    }
    document.documentElement.classList.toggle("dark", next === "dark");
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }, []);

  return { theme, toggle };
}
