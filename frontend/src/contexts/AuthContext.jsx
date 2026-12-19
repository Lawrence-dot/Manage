
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authService } from '../services/auth';
import {
  tokenStore,
  setOnUnauthorized,
  setOnTokenRefreshed,
} from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    setOnTokenRefreshed((newToken) => {
      if (active) setAccessToken(newToken);
    });

    setOnUnauthorized(() => {
      if (!active) return;

      tokenStore.clear();
      setAccessToken(null);
      setUser(null);
    });

    (async () => {
      try {
        const data = await authService.refresh();

        if (!active) return;

        if (data?.accessToken) {
          tokenStore.set(data.accessToken);
          setAccessToken(data.accessToken);
        }

        if (data?.user) {
          setUser(data.user);
        }
      } catch {
        // No valid session — expected for first-time visitors.
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const register = useCallback(async (values) => {
    const data = await authService.register(values);

    if (data && 'succeeded' in data && data.succeeded === false) {
      throw new Error(data.message || 'Registration failed.');
    }

    if (!data?.accessToken || !data?.user) {
      throw new Error(
        data?.message || 'Unexpected response from server.'
      );
    }

    tokenStore.set(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);

    return data;
  }, []);

  const login = useCallback(async (values) => {
    const data = await authService.login(values);

    if (data && 'succeeded' in data && data.succeeded === false) {
      throw new Error(data.message || 'Sign in failed.');
    }

    if (!data?.accessToken || !data?.user) {
      throw new Error(
        data?.message || 'Unexpected response from server.'
      );
    }

    tokenStore.set(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);

    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local state even if the server rejects.
    }

    tokenStore.clear();
    setAccessToken(null);
    setUser(null);
  }, []);

  const requestVerification = useCallback(
    (email) => authService.requestVerification(email),
    []
  );

  const confirmEmail = useCallback(
    (email, verificationCode) =>
      authService.confirmEmail({
        email,
        verificationCode,
      }),
    []
  );

  const value = useMemo(
    () => ({
      user,
      accessToken,
      isAuthenticated: Boolean(user),
      isLoading,
      register,
      login,
      logout,
      requestVerification,
      confirmEmail,
    }),
    [
      user,
      accessToken,
      isLoading,
      register,
      login,
      logout,
      requestVerification,
      confirmEmail,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }

  return ctx;
}
