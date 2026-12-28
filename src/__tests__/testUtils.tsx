import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "../auth/AuthContext";
import { ToastProvider } from "../components/Toast";
import { AppRoutes, createAppQueryClient } from "../App";
import type { User } from "../api/client";

export const sampleUser: User = {
  id: "0195f1b2-0001-7000-8000-000000000001",
  email: "alice@example.com",
  email_verified: true,
  display_name: "Alice Chen",
  avatar_url: "",
  role: "user",
  status: "active",
  created_at: "2026-12-28T09:00:00Z",
  updated_at: "2026-12-28T09:00:00Z",
  deleted_at: null,
};

export const sampleAdmin: User = {
  id: "0195f1b2-0002-7000-8000-000000000002",
  email: "admin@example.com",
  email_verified: true,
  display_name: "System Admin",
  avatar_url: "",
  role: "admin",
  status: "active",
  created_at: "2026-12-28T08:00:00Z",
  updated_at: "2026-12-28T08:00:00Z",
  deleted_at: null,
};

export function renderAppAt(initialEntries: string[]) {
  const qc = createAppQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}
