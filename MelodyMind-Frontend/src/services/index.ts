/**
 * Services barrel export
 * Provides centralized access to all API services
 */

export { api } from './api';
export type { ApiError } from './api';
export { Config } from './config';

export { authService } from './authService';
export type { LoginCredentials, RegisterData, GoogleAuthData } from './authService';

export { chatService } from './chatService';
export type { SendMessageParams, ListChatsParams } from './chatService';

export { voiceService } from './voiceService';

export { spotifyService } from './spotifyService';

// Google OAuth
export { 
  startGoogleAuth, 
  isGoogleAuthConfigured, 
  getRedirectUri,
} from './googleAuthService';

// Spotify OAuth (for authentication)
export { 
  startSpotifyAuth, 
  isSpotifyAuthConfigured, 
  getSpotifyRedirectUri,
} from './spotifyAuthService';
