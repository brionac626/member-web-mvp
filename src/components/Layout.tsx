import { useEffect } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LogOut, Moon, ScrollText, ShieldCheck, Sun, User as UserIcon, Users } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { RoleBadge } from "./Badge";

const COLOR_SCHEME_KEY = "color-scheme";

function toggleColorScheme() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const systemDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const system = systemDark ? "dark" : "light";

  let stored: string | null = null;
  try {
    stored = localStorage.getItem(COLOR_SCHEME_KEY);
  } catch {
    stored = null;
  }

  const currentRendered = stored === "light" || stored === "dark" ? stored : system;
  const target = currentRendered === "dark" ? "light" : "dark";

  try {
    if (target === system) {
      localStorage.removeItem(COLOR_SCHEME_KEY);
      if (meta) meta.content = "light dark";
    } else {
      localStorage.setItem(COLOR_SCHEME_KEY, target);
      if (meta) meta.content = target;
    }
  } catch {
    if (meta) meta.content = target;
  }
}

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== COLOR_SCHEME_KEY) return;
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (!meta) return;
      meta.content = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark";
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? "bg-[var(--accent-bg)] text-[var(--accent)]"
        : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
    }`;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
              <span>會員管理 MVP</span>
            </div>

            <nav aria-label="主要導覽" className="flex flex-wrap items-center gap-1">
              <NavLink to="/profile" className={navClass}>
                <UserIcon className="h-4 w-4" />
                個人中心
              </NavLink>
              {isAdmin && (
                <>
                  <NavLink to="/admin/users" className={navClass}>
                    <Users className="h-4 w-4" />
                    會員管理
                  </NavLink>
                  <NavLink to="/admin/audit-logs" className={navClass}>
                    <ScrollText className="h-4 w-4" />
                    稽核紀錄
                  </NavLink>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {user && (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="max-w-[180px] truncate text-xs text-[var(--text-muted)]">
                  {user.display_name || user.email}
                </span>
                <RoleBadge role={user.role} />
              </div>
            )}

            <button
              type="button"
              onClick={toggleColorScheme}
              aria-label="切換深淺色主題"
              className="inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            >
              <span className="theme-opt-to-dark" aria-hidden="true">
                <Moon className="h-4 w-4" />
              </span>
              <span className="theme-opt-to-light" aria-hidden="true">
                <Sun className="h-4 w-4" />
              </span>
              <span className="sr-only theme-opt-to-dark">切換為深色主題</span>
              <span className="sr-only theme-opt-to-light">切換為淺色主題</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              登出
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
