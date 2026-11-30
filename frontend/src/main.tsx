import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Dashboard from "./Dashboard";
import { AuthProvider } from "./auth/AuthContext";
import "./App.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <Dashboard />
    </AuthProvider>
  </StrictMode>
);
