/**
 * Authentication service for MelodyMind
 * Handles user registration, login, and token management
 */

import { api } from './api';
import { TokenResponse, User } from '../types/api';

// ============================================================================
// Request Types
// ============================================================================

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  username: string;
  password: string;
}

export interface GoogleAuthData {
  code: string;
  redirect_uri?: string;
}

export interface SpotifyAuthData {
  code: string;
  redirect_uri?: string;
}

export interface TokenRefreshRequest {
  refresh_token: string;
}

// ============================================================================
// Auth Service
// ============================================================================

export const authService = {
  /**
   * Login with email and password
   */
  async login(credentials: LoginCredentials): Promise<TokenResponse> {
    return api.post<TokenResponse>('/api/auth/login', credentials);
  },

  /**
   * Register a new user account
   */
  async register(data: RegisterData): Promise<TokenResponse> {
    return api.post<TokenResponse>('/api/auth/register', data);
  },

  /**
   * Authenticate with Google OAuth
   */
  async googleAuth(data: GoogleAuthData): Promise<TokenResponse> {
    return api.post<TokenResponse>('/api/auth/google', data);
  },

  /**
   * Authenticate with Spotify OAuth
   */
  async spotifyAuth(data: SpotifyAuthData): Promise<TokenResponse> {
    return api.post<TokenResponse>('/api/auth/spotify', data);
  },

  /**
   * Get current authenticated user's information
   */
  async getCurrentUser(): Promise<User> {
    return api.get<User>('/api/auth/me');
  },

  /**
   * Logout by revoking the refresh token
   */
  async logout(refreshToken: string): Promise<void> {
    await api.post('/api/auth/logout', { refresh_token: refreshToken });
  },

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken: string): Promise<TokenResponse> {
    return api.post<TokenResponse>('/api/auth/refresh', { refresh_token: refreshToken });
  },
};

export default authService;
