/**
 * Google OAuth service for MelodyMind
 * Handles Google authentication flow using expo-web-browser
 */

import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Config } from './config';

// ============================================================================
// Types
// ============================================================================

export interface GoogleAuthResult {
  type: 'success' | 'cancel' | 'error';
  code?: string;
  error?: string;
}

// ============================================================================
// Configuration
// ============================================================================

/**
 * Get the redirect URI - uses backend URL which Google accepts
 */
export function getRedirectUri(): string {
  return `${Config.apiUrl}/api/auth/callback/google`;
}

/**
 * Configuration for Google OAuth
 */
export const googleAuthConfig = {
  clientId: Config.googleClientId,
  scopes: ['profile', 'email'],
  redirectUri: getRedirectUri(),
};

// ============================================================================
// OAuth Functions
// ============================================================================

/**
 * Build the Google authorization URL
 */
function buildAuthUrl(callbackUrl: string): string {
  // Encode the callback URL in the state parameter so backend knows where to redirect
  const state = encodeURIComponent(callbackUrl);
  
  const params = new URLSearchParams({
    client_id: Config.googleClientId,
    response_type: 'code',
    redirect_uri: getRedirectUri(),
    scope: googleAuthConfig.scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state: state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Start Google OAuth flow
 * Opens browser for authentication and returns the authorization code
 */
export async function startGoogleAuth(): Promise<{ code: string; redirectUri: string } | null> {
  // Get the actual callback URL for this environment (exp:// in Expo Go, melodymind:// in standalone)
  const callbackUrl = Linking.createURL('auth/callback');
  const authUrl = buildAuthUrl(callbackUrl);
  
  console.log('Google callback URL:', callbackUrl);
  
  try {
    const result = await WebBrowser.openAuthSessionAsync(authUrl, callbackUrl);
    
    if (result.type === 'success' && result.url) {
      // Parse the callback URL for the code
      const url = new URL(result.url);
      const code = url.searchParams.get('code');
      
      if (code) {
        return { code, redirectUri: getRedirectUri() };
      }
    }
    return null;
  } catch (error) {
    console.error('Google auth error:', error);
    return null;
  }
}

/**
 * Check if Google OAuth is properly configured
 * Returns false if using placeholder values
 */
export function isGoogleAuthConfigured(): boolean {
  return (
    googleAuthConfig.clientId !== undefined &&
    !googleAuthConfig.clientId.startsWith('YOUR_')
  );
}

export default {
  startGoogleAuth,
  googleAuthConfig,
  getRedirectUri,
  isGoogleAuthConfigured,
};
