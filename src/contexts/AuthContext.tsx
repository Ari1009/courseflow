import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, whenSignedOut } from '@/lib/api';

interface User { id: string; email: string; full_name: string }
interface AuthContextType {
  user: User | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    whenSignedOut(() => setUser(null));
    api<{ user: User | null }>('auth/me').then((r) => setUser(r.user)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const enter = async (path: string, body: object) => setUser((await api<{ user: User }>(path, 'POST', body)).user);

  return (
    <AuthContext.Provider value={{
      user, loading,
      signUp: (email, password, full_name) => enter('auth/signup', { email, password, full_name }),
      signIn: (email, password) => enter('auth/signin', { email, password }),
      signOut: async () => { await api('auth/signout', 'POST'); setUser(null); },
    }}>
      {children}
    </AuthContext.Provider>
  );
};
