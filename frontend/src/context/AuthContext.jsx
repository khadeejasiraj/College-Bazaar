import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { refreshSession, setAccessToken, setAuthHandlers } from '../services/api';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

/** Where a user belongs right after login / on navigation. */
export const homePathFor = (user) => {
  if (!user) return '/login';
  if (user.role === 'ADMIN') return user.mustChangePassword ? '/admin/change-password' : '/admin';
  if (user.verificationStatus !== 'APPROVED') return '/verification-status';
  return user.accountStatus === 'SUSPENDED' ? '/account-suspended' : '/dashboard'; // Module 7
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const applySession = useCallback((data) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await authService.me();
    setUser(res.data.user);
    return res.data.user;
  }, []);

  useEffect(() => {
    setAuthHandlers({
      onSessionExpired: clear,
      onAccountStatusChanged: () => { refreshUser().catch(() => {}); },
    });
    // Restore the session from the httpOnly refresh cookie (if any).
    refreshSession()
      .then((data) => setUser(data.user))
      .catch(() => clear())
      .finally(() => setInitializing(false));
  }, [clear, refreshUser]);

  const value = useMemo(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      login: async (body) => applySession((await authService.login(body)).data),
      adminLogin: async (body) => applySession((await authService.adminLogin(body)).data),
      register: async (formData) => applySession((await authService.register(formData)).data),
      changePassword: async (body) => applySession((await authService.changePassword(body)).data),
      logout: async () => {
        try { await authService.logout(); } finally { clear(); }
      },
      refreshUser,
      setUser,
    }),
    [user, initializing, applySession, clear, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
