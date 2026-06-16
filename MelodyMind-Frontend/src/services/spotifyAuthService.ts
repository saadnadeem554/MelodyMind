/**
 * Spotify OAuth service for MelodyMind
 * Handles Spotify authentication flow using expo-web-browser
 */

import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Config } from './config';

// ============================================================================
// Configuration
// ============================================================================

// Scopes needed for authentication, playlist export, and in-app playback
const SPOTIFY_SCOPES = [
  'user-read-email',
  'user-read-private',
  'playlist-modify-public',
  'playlist-modify-private',
  // Playback scopes for Web Playback SDK (Premium users)
  'streaming',
  'user-modify-playback-state',
  'user-read-playback-state',
  // User personalization - for recommendations based on listening history
  'user-top-read',
  'user-read-recently-played',
  // Library management - for saving/removing tracks from Liked Songs
  'user-library-modify',
  'user-library-read',
];

/**
 * Get the redirect URI - uses backend URL which Spotify accepts
 */
export function getSpotifyRedirectUri(): string {
  return `${Config.apiUrl}/api/spotify/auth/callback`;
}

/**
 * Configuration for Spotify OAuth
 */
export const spotifyAuthConfig = {
  clientId: Config.spotifyClientId,
  scopes: SPOTIFY_SCOPES,
  redirectUri: getSpotifyRedirectUri(),
};

// ============================================================================
// OAuth Functions
// ============================================================================

/**
 * Build the Spotify authorization URL
 */
function buildAuthUrl(callbackUrl: string): string {
  // Encode the callback URL in the state parameter so backend knows where to redirect
  const state = encodeURIComponent(callbackUrl);
  const redirectUri = getSpotifyRedirectUri();
  
  console.log('Building Spotify auth URL with redirect_uri:', redirectUri);
  
  const params = new URLSearchParams({
    client_id: Config.spotifyClientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SPOTIFY_SCOPES.join(' '),
    show_dialog: 'true',
    state: state,
  });
  return `https://accounts.spotify.com/authorize?${params.toString()}`;
}

/**
 * Start Spotify OAuth flow
 * Opens browser for authentication and returns the authorization code
 */
export async function startSpotifyAuth(): Promise<{ code: string; redirectUri: string } | null> {
  // Get the actual callback URL for this environment (exp:// in Expo Go, melodymind:// in standalone)
  const callbackUrl = Linking.createURL('spotify/callback');
  const authUrl = buildAuthUrl(callbackUrl);
  
  console.log('Spotify callback URL:', callbackUrl);
  
  try {
    const result = await WebBrowser.openAuthSessionAsync(authUrl, callbackUrl);
    
    if (result.type === 'success' && result.url) {
      // Parse the callback URL for the code
      const url = new URL(result.url);
      const code = url.searchParams.get('code');
      
      if (code) {
        return { code, redirectUri: getSpotifyRedirectUri() };
      }
    }
    return null;
  } catch (error) {
    console.error('Spotify auth error:', error);
    return null;
  }
}

/**
 * Check if Spotify OAuth is properly configured
 */
export function isSpotifyAuthConfigured(): boolean {
  return (
    spotifyAuthConfig.clientId !== undefined &&
    !spotifyAuthConfig.clientId.startsWith('YOUR_')
  );
}

export default {
  startSpotifyAuth,
  spotifyAuthConfig,
  getSpotifyRedirectUri,
  isSpotifyAuthConfigured,
};
