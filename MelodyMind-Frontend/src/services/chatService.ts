/**
 * Chat service for MelodyMind
 * Handles chat CRUD operations and AI agent messaging
 */

import { api } from './api';
import {
  ChatListResponse,
  ChatDetailResponse,
  AgentRequest,
  AgentResponse,
  UpdateChatRequest,
} from '../types/api';

// ============================================================================
// Request Types
// ============================================================================

export interface SendMessageParams {
  message: string;
  chat_id?: string;
  mode?: 'text' | 'voice';
  include_web_search?: boolean;
  stream?: boolean;
}

export interface ListChatsParams {
  limit?: number;
  offset?: number;
}

// ============================================================================
// Chat Service
// ============================================================================

export const chatService = {
  /**
   * List all chats for the current user
   */
  async listChats(params: ListChatsParams = {}): Promise<ChatListResponse> {
    const { limit = 50, offset = 0 } = params;
    return api.get<ChatListResponse>(`/api/chats?limit=${limit}&offset=${offset}`);
  },

  /**
   * Get a specific chat with all messages
   */
  async getChat(chatId: string): Promise<ChatDetailResponse> {
    return api.get<ChatDetailResponse>(`/api/chats/${chatId}`);
  },

  /**
   * Send a message to the AI agent and get a response
   */
  async sendMessage(params: SendMessageParams): Promise<AgentResponse> {
    const request: AgentRequest = {
      message: params.message,
      chat_id: params.chat_id,
      mode: params.mode || 'text',
      include_web_search: params.include_web_search ?? true,
      stream: params.stream ?? false,
    };
    return api.post<AgentResponse>('/api/chats/message', request);
  },

  /**
   * Update a chat (e.g., rename it)
   */
  async updateChat(chatId: string, data: UpdateChatRequest): Promise<ChatDetailResponse> {
    return api.patch<ChatDetailResponse>(`/api/chats/${chatId}`, data);
  },

  /**
   * Delete a chat and all its messages
   */
  async deleteChat(chatId: string): Promise<void> {
    await api.delete(`/api/chats/${chatId}`);
  },

  /**
   * Clear all messages from a chat while keeping the chat itself
   */
  async clearChat(chatId: string): Promise<void> {
    await api.post(`/api/chats/${chatId}/clear`);
  },

  /**
   * Upload an image to a chat
   */
  async uploadImage(chatId: string, imageUri: string): Promise<{
    message_id: string;
    image_url: string;
    thumbnail_url?: string;
    metadata: {
      width: number;
      height: number;
      format: string;
      size_bytes: number;
    };
    upload_timestamp?: string;
  }> {
    const formData = new FormData();
    
    // Create file object from image URI
    const filename = imageUri.split('/').pop() || `image_${Date.now()}.jpg`;
    const match = /\.(\w+)$/.exec(filename.toLowerCase());
    const type = match ? `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}` : 'image/jpeg';
    
    formData.append('file', {
      uri: imageUri,
      name: filename,
      type,
    } as any);

    return api.uploadFile<{
      message_id: string;
      image_url: string;
      thumbnail_url?: string;
      metadata: {
        width: number;
        height: number;
        format: string;
        size_bytes: number;
      };
      upload_timestamp?: string;
    }>(`/api/chats/${chatId}/upload-image`, formData);
  },

  /**
   * Upload an image with optional caption and get AI analysis/music recommendations
   */
  async uploadImageWithAnalysis(
    chatId: string, 
    imageUri: string, 
    caption?: string
  ): Promise<{
    message: string;
    chat_id: string;
    image_url: string;
    thumbnail_url?: string;
    caption?: string;
    processing_time_ms: number;
    image_metadata: {
      width: number;
      height: number;
      format: string;
      size_bytes: number;
      public_id: string;
    };
    playlist?: {
      id: string;
      title: string;
      description: string;
      songs: Array<{
        id: string;
        title: string;
        artist: string;
        album: string | null;
        duration_ms: number | null;
        spotify_uri: string | null;
        preview_url: string | null;
        cover_image: string | null;
        similarity_score: number | null;
      }>;
      total_songs: number;
    };
    web_search_results?: Array<{
      title: string;
      url: string;
      content: string;
    }>;
  }> {
    const formData = new FormData();
    
    // Create file object from image URI
    const filename = imageUri.split('/').pop() || `image_${Date.now()}.jpg`;
    const match = /\.(\w+)$/.exec(filename.toLowerCase());
    const type = match ? `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}` : 'image/jpeg';
    
    formData.append('file', {
      uri: imageUri,
      name: filename,
      type,
    } as any);

    // Add caption if provided
    if (caption) {
      formData.append('caption', caption);
    }

    return api.uploadFile<{
      message: string;
      chat_id: string;
      image_url: string;
      thumbnail_url?: string;
      caption?: string;
      processing_time_ms: number;
      image_metadata: {
        width: number;
        height: number;
        format: string;
        size_bytes: number;
        public_id: string;
      };
      playlist?: {
        id: string;
        title: string;
        description: string;
        songs: Array<{
          title: string;
          artist: string;
          spotify_url: string | null;
          preview_url: string | null;
          duration_ms: number | null;
          position: number;
        }>;
        total_songs: number;
      };
      web_search_results?: Array<{
        title: string;
        url: string;
        content: string;
      }>;
    }>(`/api/chats/${chatId}/upload-image-with-analysis`, formData);
  },

  /**
   * Create a streaming connection for real-time responses
   * Returns an EventSource-like object for SSE
   */
  createStreamConnection(params: SendMessageParams): {
    url: string;
    body: string;
    headers: Record<string, string>;
  } {
    const request: AgentRequest = {
      message: params.message,
      chat_id: params.chat_id,
      mode: params.mode || 'text',
      include_web_search: params.include_web_search ?? true,
      stream: true,
    };

    return {
      url: '/api/chats/message/stream',
      body: JSON.stringify(request),
      headers: {
        'Content-Type': 'application/json',
      },
    };
  },
};

export default chatService;
