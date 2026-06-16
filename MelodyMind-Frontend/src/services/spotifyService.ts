/**
 * Spotify service for MelodyMind
 * Handles Spotify OAuth and playlist export functionality
 */

import { api } from './api';
import {
  SpotifyStatusResponse,
  SpotifyConnectResponse,
  SpotifyDisconnectResponse,
  PlaylistExportRequest,
  PlaylistExportResponse,
} from '../types/api';

// ============================================================================
// Types
// ============================================================================

export interface SpotifyAccessTokenResponse {
  access_token: string;
  expires_in: number;
}

export interface SpotifyPlayerState {
  is_playing: boolean;
  track_name: string | null;
  artist_name: string | null;
  album_name: string | null;
  album_art_url: string | null;
  track_uri: string | null;
  progress_ms: number;
  duration_ms: number;
  device_id: string | null;
  device_name: string | null;
}

export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  volume_percent: number;
}

export interface SpotifyDevicesResponse {
  devices: SpotifyDevice[];
}

// ============================================================================
// Spotify Service
// ============================================================================

export const spotifyService = {
  /**
   * Check Spotify connection status
   * Returns whether the user has connected their Spotify account
   */
  async getStatus(): Promise<SpotifyStatusResponse> {
    return api.get<SpotifyStatusResponse>('/api/spotify/status');
  },

  /**
   * Initiate Spotify OAuth flow
   * Returns an authorization URL to redirect the user to
   */
  async connect(): Promise<SpotifyConnectResponse> {
    return api.get<SpotifyConnectResponse>('/api/spotify/connect');
  },

  /**
   * Disconnect Spotify account
   * Removes stored Spotify tokens
   */
  async disconnect(): Promise<SpotifyDisconnectResponse> {
    return api.post<SpotifyDisconnectResponse>('/api/spotify/disconnect');
  },

  /**
   * Export a MelodyMind playlist to Spotify
   * Creates a new playlist in the user's Spotify account
   */
  async exportPlaylist(playlistId: string): Promise<PlaylistExportResponse> {
    const request: PlaylistExportRequest = {
      playlist_id: playlistId,
    };
    return api.post<PlaylistExportResponse>('/api/spotify/export', request);
  },

  /**
   * Manually refresh Spotify access token
   * Usually done automatically, but can be triggered manually if needed
   */
  async refreshToken(): Promise<SpotifyStatusResponse> {
    return api.post<SpotifyStatusResponse>('/api/spotify/refresh-token');
  },

  /**
   * Trigger playback of a track on the user's active Spotify device (10s timeout)
   */
  async playTrack(trackUri: string, deviceId?: string): Promise<void> {
    await api.post('/api/spotify/play', {
      track_uri: trackUri,
      device_id: deviceId,
    }, 10000);
  },

  /**
   * Ultra-fast play track - uses cached token and pooled connections (3s timeout)
   * Skips device lookup for maximum speed. Use when you have an active device.
   */
  async fastPlayTrack(trackUri: string, deviceId?: string): Promise<boolean> {
    try {
      const response = await api.post<{ success: boolean }>('/api/spotify/player/fast-play', {
        track_uri: trackUri,
        device_id: deviceId,
      }, 3000);
      return response.success;
    } catch {
      return false;
    }
  },

  /**
   * Get a valid access token for the Web Playback SDK
   * This token can be used by the SpotifyWebPlayer component to stream music
   */
  async getAccessToken(): Promise<SpotifyAccessTokenResponse> {
    return api.get<SpotifyAccessTokenResponse>('/api/spotify/token');
  },

  // ==========================================================================
  // Playback Control Methods (Remote Control via Web API)
  // ==========================================================================

  /**
   * Get the current player state from Spotify (3s timeout)
   */
  async getPlayerState(): Promise<SpotifyPlayerState> {
    return api.get<SpotifyPlayerState>('/api/spotify/player/state', 3000);
  },

  /**
   * Get list of available Spotify devices (3s timeout)
   */
  async getDevices(): Promise<SpotifyDevicesResponse> {
    return api.get<SpotifyDevicesResponse>('/api/spotify/player/devices', 3000);
  },

  /**
   * Pause playback (2s timeout - ultra-fast)
   */
  async pause(): Promise<void> {
    await api.post('/api/spotify/player/pause', undefined, 2000);
  },

  /**
   * Resume playback (2s timeout - ultra-fast)
   */
  async resume(): Promise<void> {
    await api.post('/api/spotify/player/resume', undefined, 2000);
  },

  /**
   * Skip to next track (3s timeout)
   */
  async skipToNext(): Promise<void> {
    await api.post('/api/spotify/player/next', undefined, 3000);
  },

  /**
   * Skip to previous track (3s timeout)
   */
  async skipToPrevious(): Promise<void> {
    await api.post('/api/spotify/player/previous', undefined, 3000);
  },

  /**
   * Seek to a position in the current track (3s timeout)
   */
  async seek(positionMs: number): Promise<void> {
    await api.post('/api/spotify/player/seek', { position_ms: positionMs }, 3000);
  },

  /**
   * Transfer playback to a specific device (5s timeout)
   */
  async transferPlayback(deviceId: string, play: boolean = true): Promise<void> {
    await api.post('/api/spotify/player/transfer', { device_id: deviceId, play }, 5000);
  },

  // ==========================================================================
  // User Music Profile
  // ==========================================================================

  /**
   * Get user's music profile including top artists, tracks, and genres
   */
  async getMusicProfile(): Promise<import('../types/api').UserMusicProfileResponse> {
    return api.get<import('../types/api').UserMusicProfileResponse>('/api/spotify/user/music-profile');
  },

  // ==========================================================================
  // Library Management
  // ==========================================================================

  /**
   * Save a track to the user's Liked Songs library
   * Gracefully handles duplicates
   */
  async saveToLikedSongs(trackId: string): Promise<{ success: boolean; already_saved: boolean; message: string }> {
    return api.post<{ success: boolean; already_saved: boolean; message: string }>(
      '/api/spotify/tracks/save',
      { track_id: trackId },
      5000
    );
  },
};

export default spotifyService;
