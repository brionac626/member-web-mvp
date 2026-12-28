import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  apiClient,
  refreshSessionSingleFlight,
  registerSessionCallbacks,
  setAccessToken,
  type AuthTokenResponse,
  type User,
} from "../api/client";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  applySession: (data: AuthTokenResponse) => void;
  updateUserLocal: (user: User) => void;
  logout: () => Promise<void>;
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = useCallback((data: AuthTokenResponse) => {
    setAccessToken(data.access_token);
    setUser(data.user);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const updateUserLocal = useCallback((nextUser: User) => {
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.POST("/v1/auth/logout", { body: {} });
    } catch {
      // Clear local session even if backend session already expired.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    registerSessionCallbacks({
      onUpdated: (data) => setUser(data.user),
      onExpired: () => {
        setAccessToken(null);
        setUser(null);
        queryClient.clear();
      },
    });
  }, [queryClient]);

  // Silent session bootstrap via HttpOnly refresh cookie on initial load.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await refreshSessionSingleFlight();
        if (active && res) {
          setUser(res.user);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const value: AuthContextValue = {
    user,
    isLoading,
    isAuthenticated: user !== null,
    isAdmin: user?.role === "admin",
    applySession,
    updateUserLocal,
    logout,
    clearSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
