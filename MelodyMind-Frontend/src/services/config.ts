/**
 * Environment configuration for the MelodyMind mobile app.
 *
 * Configure values through Expo public environment variables:
 * - EXPO_PUBLIC_API_URL
 * - EXPO_PUBLIC_SPOTIFY_CLIENT_ID
 * - EXPO_PUBLIC_GOOGLE_CLIENT_ID
 * - EXPO_PUBLIC_APP_SCHEME
 */

const FALLBACK_API_URL = 'http://localhost:8000';
const FALLBACK_SPOTIFY_CLIENT_ID = 'YOUR_SPOTIFY_CLIENT_ID';
const FALLBACK_GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID';
const FALLBACK_APP_SCHEME = 'melodymind';

const normalizeValue = (value: string | undefined, fallback: string): string => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
};

export const Config = {
  apiUrl: normalizeValue(process.env.EXPO_PUBLIC_API_URL, FALLBACK_API_URL),
  spotifyClientId: normalizeValue(
    process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID,
    FALLBACK_SPOTIFY_CLIENT_ID
  ),
  googleClientId: normalizeValue(
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
    FALLBACK_GOOGLE_CLIENT_ID
  ),
  appScheme: normalizeValue(process.env.EXPO_PUBLIC_APP_SCHEME, FALLBACK_APP_SCHEME),
  tokenRefreshThreshold: 5 * 60 * 1000, // 5 minutes before expiry
};

export default Config;
