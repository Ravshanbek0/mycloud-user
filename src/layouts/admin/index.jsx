import React, { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "components/navbar";
import Sidebar from "components/sidebar";
import Footer from "components/footer/Footer";
import routes from "routes.js";
import NotFoundPage from "views/admin/NotFoundPage";
import { ShellProvider, useShell } from "./ShellContext";

const adminRoutes = routes
  .flatMap((route) => (route.collapse && route.items ? route.items : [route]))
  .filter((route) => route.layout === "/admin");

const Shell = () => {
  const { pathname } = useLocation();
  const { refresh } = useShell();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Sahifa almashganda: yuqoriga qaytish, mobil menyuni yopish, balans/savat sonini yangilash
  useEffect(() => {
    window.scrollTo(0, 0);
    setSidebarOpen(false);
    refresh();
  }, [pathname, refresh]);

  return (
    <div className="min-h-screen">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        <Navbar onOpenSidenav={() => setSidebarOpen(true)} />
        <main key={pathname} className="mx-auto w-full max-w-7xl flex-1 animate-fade-in px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Routes>
            {adminRoutes.map((route) => (
              <Route key={route.path} path={`/${route.path}`} element={route.component} />
            ))}
            {/* "Yordam" guruhi: tiketlar sahifasi support/help da */}
            <Route path="support" element={<Navigate to="/admin/support/help" replace />} />
            <Route path="/" element={<Navigate to="/admin/default" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </div>
  );
}

export default function Admin() {
  return (
    <ShellProvider>
      <Shell />
    </ShellProvider>
  );
}
