import { apiRequest } from './queryClient';

export interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'shop_owner';
  firstName?: string;
  lastName?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export const authApi = {
  login: async (username: string, password: string): Promise<AuthResponse> => {
    const response = await apiRequest('POST', '/api/auth/login', { username, password });
    return response.json();
  },

  register: async (userData: {
    username: string;
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    role?: 'admin' | 'shop_owner';
  }): Promise<AuthResponse> => {
    const response = await apiRequest('POST', '/api/auth/register', userData);
    return response.json();
  },

  logout: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
  }
};

export const getStoredAuth = (): { token: string; user: User } | null => {
  const token = localStorage.getItem('auth_token');
  const userStr = localStorage.getItem('auth_user');
  
  if (!token || !userStr) return null;
  
  try {
    const user = JSON.parse(userStr);
    return { token, user };
  } catch {
    return null;
  }
};

export const storeAuth = (auth: AuthResponse) => {
  localStorage.setItem('auth_token', auth.token);
  localStorage.setItem('auth_user', JSON.stringify(auth.user));
};

export const getAuthToken = (): string | null => {
  return localStorage.getItem('auth_token');
};
