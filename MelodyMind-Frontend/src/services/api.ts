/**
 * Core API client for MelodyMind backend communication
 * Handles authentication, token refresh, and request/response processing
 */

import * as SecureStore from 'expo-secure-store';
import { Config } from './config';

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';

export interface ApiError {
  detail: string;
  status: number;
}

class ApiClient {
  private baseUrl: string;
  private accessToken: string | null = null;
  private onLogoutCallback: (() => void) | null = null;

  constructor() {
    this.baseUrl = Config.apiUrl;
  }

  /**
   * Set callback to be invoked when tokens are cleared (e.g., refresh fails)
   */
  setLogoutCallback(callback: () => void): void {
    this.onLogoutCallback = callback;
  }

  /**
   * Initialize the API client by loading stored tokens
   */
  async init(): Promise<void> {
    try {
      this.accessToken = await SecureStore.getItemAsync(TOKEN_KEY);
    } catch (error) {
      console.warn('Failed to load stored token:', error);
      this.accessToken = null;
    }
  }

  /**
   * Store authentication tokens securely
   */
  async setTokens(accessToken: string, refreshToken: string): Promise<void> {
    this.accessToken = accessToken;
    await SecureStore.setItemAsync(TOKEN_KEY, accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  }

  /**
   * Clear all stored tokens (logout)
   */
  async clearTokens(): Promise<void> {
    this.accessToken = null;
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    } catch (error) {
      console.warn('Failed to clear tokens:', error);
    }
  }

  /**
   * Get the stored refresh token
   */
  async getRefreshToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch (error) {
      console.warn('Failed to get refresh token:', error);
      return null;
    }
  }

  /**
   * Check if user is authenticated (has access token)
   */
  isAuthenticated(): boolean {
    return this.accessToken !== null;
  }

  /**
   * Attempt to refresh the access token using the refresh token
   */
  private async refreshAccessToken(): Promise<boolean> {
    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) return false;

    try {
      const response = await fetch(`${this.baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (response.ok) {
        const data = await response.json();
        await this.setTokens(data.access_token, data.refresh_token);
        return true;
      }
    } catch (error) {
      console.error('Token refresh failed:', error);
    }
    
    // If refresh failed, clear tokens and notify logout
    await this.clearTokens();
    if (this.onLogoutCallback) {
      this.onLogoutCallback();
    }
    return false;
  }

  /**
   * Make an authenticated API request
   */
  async request<T>(
    endpoint: string,
    options: RequestInit = {},
    timeoutMs: number = 120000  // 2 minutes - AI processing can be slow
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    let response: Response;
    
    try {
      // Add configurable timeout to prevent hanging
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      
      response = await fetch(url, { ...options, headers, signal: controller.signal });
      clearTimeout(timeoutId);
    } catch (error: any) {
      // Network error or timeout
      if (error.name === 'AbortError') {
        throw { 
          detail: 'Request timed out. Please check your connection.', 
          status: 0 
        } as ApiError;
      }
      throw { 
        detail: 'Network error. Please check your internet connection.', 
        status: 0 
      } as ApiError;
    }

    // Handle 401 - try refresh token
    if (response.status === 401 && this.accessToken) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${this.accessToken}`;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
          
          response = await fetch(url, { ...options, headers, signal: controller.signal });
          clearTimeout(timeoutId);
          
          // If still 401 after refresh, auth is broken - force logout
          if (response.status === 401) {
            console.error('Still 401 after token refresh - forcing logout');
            await this.clearTokens();
            if (this.onLogoutCallback) {
              this.onLogoutCallback();
            }
            throw { 
              detail: 'Authentication expired. Please log in again.', 
              status: 401 
            } as ApiError;
          }
        } catch (error) {
          throw { 
            detail: 'Network error. Please check your internet connection.', 
            status: 0 
          } as ApiError;
        }
      } else {
        // Refresh failed, user logged out - throw auth error
        throw { 
          detail: 'Authentication expired. Please log in again.', 
          status: 401 
        } as ApiError;
      }
    }

    if (!response.ok) {
      let errorDetail = 'Request failed';
      try {
        const errorBody = await response.json();
        errorDetail = errorBody.detail || errorBody.message || errorDetail;
      } catch {
        // If parsing fails, use status text
        errorDetail = response.statusText || errorDetail;
      }
      
      throw { 
        detail: errorDetail, 
        status: response.status 
      } as ApiError;
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    return response.json();
  }

  /**
   * GET request helper
   */
  async get<T>(endpoint: string, timeoutMs?: number): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET' }, timeoutMs ?? 30000);
  }

  /**
   * POST request helper
   */
  async post<T>(endpoint: string, body?: unknown, timeoutMs?: number): Promise<T> {
    // Default to 120s for most endpoints (AI processing can be slow)
    // Auth endpoints get same treatment
    const timeout = timeoutMs ?? 120000;
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }, timeout);
  }

  /**
   * PATCH request helper
   */
  async patch<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  /**
   * PUT request helper
   */
  async put<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  /**
   * DELETE request helper
   */
  async delete(endpoint: string): Promise<void> {
    await this.request(endpoint, { method: 'DELETE' });
  }

  /**
   * Upload file with multipart form data (for voice, images)
   */
  async uploadFile<T>(
    endpoint: string,
    formData: FormData
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    
    const headers: Record<string, string> = {};
    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }
    // Don't set Content-Type - let fetch set it with boundary for multipart

    let response: Response;
    
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minutes for uploads + processing
      
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        throw { 
          detail: 'Upload timed out. Please try again.', 
          status: 0 
        } as ApiError;
      }
      throw { 
        detail: 'Upload failed. Please check your internet connection.', 
        status: 0 
      } as ApiError;
    }

    // Handle 401 - try refresh token
    if (response.status === 401 && this.accessToken) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${this.accessToken}`;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minutes
          
          response = await fetch(url, {
            method: 'POST',
            headers,
            body: formData,
            signal: controller.signal,
          });
          clearTimeout(timeoutId);
          
          // If still 401 after refresh, auth is broken - force logout
          if (response.status === 401) {
            console.error('Still 401 after token refresh - forcing logout');
            await this.clearTokens();
            if (this.onLogoutCallback) {
              this.onLogoutCallback();
            }
            throw { 
              detail: 'Authentication expired. Please log in again.', 
              status: 401 
            } as ApiError;
          }
        } catch (error) {
          throw { 
            detail: 'Upload failed. Please check your internet connection.', 
            status: 0 
          } as ApiError;
        }
      } else {
        // Refresh failed, user logged out - throw auth error
        throw { 
          detail: 'Authentication expired. Please log in again.', 
          status: 401 
        } as ApiError;
      }
    }

    if (!response.ok) {
      let errorDetail = 'Upload failed';
      try {
        const errorBody = await response.json();
        errorDetail = errorBody.detail || errorBody.message || errorDetail;
      } catch {
        errorDetail = response.statusText || errorDetail;
      }
      
      throw { 
        detail: errorDetail, 
        status: response.status 
      } as ApiError;
    }

    return response.json();
  }
}

// Export singleton instance
export const api = new ApiClient();
