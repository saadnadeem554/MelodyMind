/**
 * Core API types for MelodyMind
 * These types match the backend Pydantic schemas
 */

// ============================================================================
// User Types
// ============================================================================

export interface User {
  id: string;
  email: string;
  username: string;
  google_id: string | null;
  spotify_user_id: string | null;
  has_spotify_connected: boolean;
  created_at: string;
  updated_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

// ============================================================================
// Chat Types
// ============================================================================

export interface ChatSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_message_preview: string | null;
}

export interface ChatListResponse {
  chats: ChatSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface AgentMessage {
  role: 'user' | 'assistant';
  content: string;
  image_url?: string;
  playlist?: GeneratedPlaylist;
}

export interface ChatDetailResponse {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: AgentMessage[];
  playlists?: Record<string, unknown>[];
}

export interface PlaylistSong {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration_ms?: number;
  spotify_uri?: string;
  preview_url?: string;
  cover_image?: string;
  similarity_score?: number;
  metadata?: Record<string, unknown>;
}

export interface GeneratedPlaylist {
  id?: string;  // Database playlist ID for export
  title: string;
  description: string;
  query: string;
  songs: PlaylistSong[];
  total_duration_ms?: number;
  mood?: string;
}

export interface WebSearchResult {
  title: string;
  url: string;
  content: string;
  score?: number;
}

export interface AgentRequest {
  message: string;
  image_url?: string;
  chat_id?: string;
  mode?: 'text' | 'voice';
  include_web_search?: boolean;
  stream?: boolean;
}

export interface AgentResponse {
  message: string;
  chat_id: string;
  playlist?: GeneratedPlaylist;
  web_search_results?: WebSearchResult[];
  mode: string;
  processing_time_ms?: number;
}

export interface AgentStreamChunk {
  type: 'text' | 'playlist' | 'done' | 'error';
  content?: string;
  playlist?: GeneratedPlaylist;
  chat_id?: string;
  message?: string;
}

export interface UpdateChatRequest {
  title?: string;
}

// ============================================================================
// Voice Types
// ============================================================================

export type AudioFormat = 'webm' | 'mp3' | 'wav' | 'm4a' | 'ogg';

export type VoicePersona = 'default' | 'energetic' | 'soothing' | 'friendly';

export type ConversationPhase = 
  | 'greeting' 
  | 'exploration' 
  | 'deepening' 
  | 'transition' 
  | 'music_ready' 
  | 'listening';

export interface VoicePersonaInfo {
  id: string;
  name: string;
  description: string;
}

export interface VoiceCapabilities {
  stt_available: boolean;
  tts_available: boolean;
  supported_input_formats: AudioFormat[];
  supported_output_formats: AudioFormat[];
  available_personas: VoicePersonaInfo[];
  max_audio_duration_seconds: number;
}

export interface VoiceSessionCreate {
  voice_persona?: VoicePersona;
  metadata?: Record<string, unknown>;
}

export interface VoiceSessionResponse {
  session_id: string;
  created_at: string;
  phase: ConversationPhase;
  voice_persona: string;
  greeting_text: string;
  greeting_audio: string; // base64 encoded
  audio_format: AudioFormat;
}

export interface VoicePlaylistSong {
  id: string;
  title: string;
  artist: string;
  album?: string;
  spotify_uri?: string;
  preview_url?: string;
}

export interface VoicePlaylist {
  title: string;
  description: string;
  songs: VoicePlaylistSong[];
  mood?: string;
}

export interface VoiceMessageResponse {
  session_id: string;
  transcript?: string;
  response_text: string;
  response_audio: string; // base64 encoded
  audio_format: AudioFormat;
  audio_duration_estimate: number;
  playlist?: VoicePlaylist;
  phase: ConversationPhase;
  ready_for_music: boolean;
  processing_time_ms: number;
}

export interface VoiceSessionStatus {
  session_id: string;
  is_active: boolean;
  phase: ConversationPhase;
  message_count: number;
  playlists_suggested: number;
  created_at: string;
  last_activity: string;
  ready_for_music: boolean;
  emotional_context: {
    primary_emotion?: string;
    sentiment?: string;
    needs_support?: boolean;
    conversation_depth?: number;
  };
}

export interface VoiceSessionEnd {
  session_id: string;
  duration_seconds: number;
  message_count: number;
  playlists_suggested: number;
  summary?: string;
}

export interface VoiceError {
  error: string;
  message: string;
  session_id?: string;
}

// ============================================================================
// Spotify Types
// ============================================================================

export interface SpotifyStatusResponse {
  connected: boolean;
  spotify_user_id?: string;
  expires_at?: string;
}

export interface SpotifyConnectResponse {
  authorization_url: string;
  state: string;
}

export interface SpotifyCallbackResponse {
  success: boolean;
  spotify_user_id?: string;
  message: string;
}

export interface SpotifyDisconnectResponse {
  success: boolean;
  message: string;
}

export interface PlaylistExportRequest {
  playlist_id: string;
}

export interface PlaylistExportResponse {
  success: boolean;
  spotify_url?: string;
  spotify_playlist_id?: string;
  tracks_found: number;
  tracks_not_found: number;
  error_message?: string;
}

// ============================================================================
// Search Types
// ============================================================================

export interface SearchRequest {
  query: string;
  limit?: number;
}

export interface SongResult {
  track_id: string;
  title: string;
  artist: string;
  spotify_id?: string;
  album?: string;
  score: number;
}

export interface SearchResponse {
  query: string;
  results: SongResult[];
  total: number;
}

// ============================================================================
// User Music Profile Types
// ============================================================================

export interface TopArtist {
  id: string;
  name: string;
  image_url?: string;
  genres: string[];
}

export interface TopTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  image_url?: string;
}

export interface RecentlyPlayed {
  track_name: string;
  artist_name: string;
  played_at: string;
  image_url?: string;
}

export interface UserMusicProfileResponse {
  top_artists: TopArtist[];
  top_tracks: TopTrack[];
  top_genres: string[];
  recently_played: RecentlyPlayed[];
}

// ============================================================================
// Health Types
// ============================================================================

export interface HealthResponse {
  status: string;
  service: string;
  environment: string;
  timestamp: string;
}

export interface ReadinessResponse {
  status: string;
  database: string;
  timestamp: string;
}
