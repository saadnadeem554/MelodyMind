/**
 * Authentication Context for MelodyMind
 * Manages authentication state across the app
 */

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api } from '../services/api';
import { authService, LoginCredentials, RegisterData, GoogleAuthData, SpotifyAuthData } from '../services/authService';
import { User, TokenResponse } from '../types/api';

// ============================================================================
// Types
// ============================================================================

interface AuthContextType {
  /** Current authenticated user, null if not logged in */
  user: User | null;
  /** Whether the user is authenticated */
  isAuthenticated: boolean;
  /** Whether auth state is being initialized/checked */
  isLoading: boolean;
  /** Login with email and password */
  login: (credentials: LoginCredentials) => Promise<void>;
  /** Register a new account */
  register: (data: RegisterData) => Promise<void>;
  /** Login with Google OAuth */
  googleLogin: (data: GoogleAuthData) => Promise<void>;
  /** Login with Spotify OAuth */
  spotifyLogin: (data: SpotifyAuthData) => Promise<void>;
  /** Logout the current user */
  logout: () => Promise<void>;
  /** Refresh the current user's data */
  refreshUser: () => Promise<void>;
}

// ============================================================================
// Context
// ============================================================================

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ============================================================================
// Provider
// ============================================================================

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  /**
   * Handle successful authentication response
   * Stores tokens and sets user
   */
  const handleAuthResponse = useCallback(async (response: TokenResponse) => {
    await api.setTokens(response.access_token, response.refresh_token);
    setUser(response.user);
  }, []);

  /**
   * Force logout without calling API (for token expiry scenarios)
   */
  const forceLogout = useCallback(async () => {
    console.log('Force logout triggered - clearing auth state');
    await api.clearTokens();
    setUser(null);
  }, []);

  /**
   * Initialize authentication on app mount
   * Checks for existing session
   */
  useEffect(() => {
    // Register logout callback with API client
    api.setLogoutCallback(forceLogout);

    const initAuth = async () => {
      try {
        // Initialize the API client (loads tokens from secure storage)
        await api.init();
        const token = await SecureStore.getItemAsync('auth_token');
        
        if (token) {
          console.log('Found existing token, validating...');
          
          // Validate token - no timeout, let API handle errors naturally
          try {
            const currentUser = await authService.getCurrentUser();
            console.log('Token validated successfully');
            setUser(currentUser as any);
          } catch (error) {
            console.log('Token validation failed:', error);
            // Clear invalid/expired tokens
            await api.clearTokens();
          }
        }
      } catch (error) {
        console.log('Auth init error:', error);
        await api.clearTokens();
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []); // Empty deps - only run once on mount

  /**
   * Login with email and password
   */
  const login = useCallback(async (credentials: LoginCredentials) => {
    const response = await authService.login(credentials);
    await handleAuthResponse(response);
  }, [handleAuthResponse]);

  /**
   * Register a new account
   */
  const register = useCallback(async (data: RegisterData) => {
    const response = await authService.register(data);
    await handleAuthResponse(response);
  }, [handleAuthResponse]);

  /**
   * Login with Google OAuth
   */
  const googleLogin = useCallback(async (data: GoogleAuthData) => {
    const response = await authService.googleAuth(data);
    await handleAuthResponse(response);
  }, [handleAuthResponse]);

  /**
   * Login with Spotify OAuth
   */
  const spotifyLogin = useCallback(async (data: SpotifyAuthData) => {
    const response = await authService.spotifyAuth(data);
    await handleAuthResponse(response);
  }, [handleAuthResponse]);

  /**
   * Logout the current user
   * Attempts to call logout API, then clears local tokens
   */
  const logout = useCallback(async () => {
    try {
      const refreshToken = await api.getRefreshToken();
      if (refreshToken) {
        await authService.logout(refreshToken);
      }
    } catch (error) {
      console.log('Logout API call failed, clearing local tokens');
    } finally {
      await api.clearTokens();
      setUser(null);
    }
  }, []);

  /**
   * Refresh the current user's data from the server
   */
  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      console.error('Failed to refresh user:', error);
    }
  }, []);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    register,
    googleLogin,
    spotifyLogin,
    logout,
    refreshUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ============================================================================
// Hook
// ============================================================================

/**
 * Hook to access authentication context
 * Must be used within an AuthProvider
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
