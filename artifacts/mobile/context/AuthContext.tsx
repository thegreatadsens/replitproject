import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAuthTokenGetter } from '@workspace/api-client-react';
import { loginCustomer, registerCustomer } from '@workspace/api-client-react';
import type { CustomerProfile, LoginRequest, RegisterRequest } from '@workspace/api-client-react';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

interface AuthContextValue {
  token: string | null;
  user: CustomerProfile | null;
  isLoading: boolean;
  login: (req: LoginRequest) => Promise<void>;
  register: (req: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  token: null,
  user: null,
  isLoading: true,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  isAuthenticated: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    setAuthTokenGetter(() => tokenRef.current);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [storedToken, storedUser] = await Promise.all([
          AsyncStorage.getItem(TOKEN_KEY),
          AsyncStorage.getItem(USER_KEY),
        ]);
        if (storedToken) {
          tokenRef.current = storedToken;
          setToken(storedToken);
        }
        if (storedUser) {
          setUser(JSON.parse(storedUser));
        }
      } catch {}
      setIsLoading(false);
    })();
  }, []);

  const login = async (req: LoginRequest) => {
    const res = await loginCustomer(req);
    tokenRef.current = res.token;
    setToken(res.token);
    setUser(res.user);
    await Promise.all([
      AsyncStorage.setItem(TOKEN_KEY, res.token),
      AsyncStorage.setItem(USER_KEY, JSON.stringify(res.user)),
    ]);
  };

  const register = async (req: RegisterRequest) => {
    const res = await registerCustomer(req);
    tokenRef.current = res.token;
    setToken(res.token);
    setUser(res.user);
    await Promise.all([
      AsyncStorage.setItem(TOKEN_KEY, res.token),
      AsyncStorage.setItem(USER_KEY, JSON.stringify(res.user)),
    ]);
  };

  const logout = async () => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    await Promise.all([
      AsyncStorage.removeItem(TOKEN_KEY),
      AsyncStorage.removeItem(USER_KEY),
    ]);
  };

  return (
    <AuthContext.Provider value={{ token, user, isLoading, login, register, logout, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
