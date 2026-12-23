import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import routes from "routes.js";

/** Auth marshrutlari. Har bir sahifa o'zini `AuthShell` ichida chizadi (kenglik sahifaga bog'liq). */
export default function Auth() {
  return (
    <Routes>
      {routes
        .filter((route) => route.layout === "/auth")
        .map((route) => (
          <Route key={route.path} path={`/${route.path}`} element={route.component} />
        ))}
      <Route path="/" element={<Navigate to="/auth/sign-in" replace />} />
    </Routes>
  );
}
