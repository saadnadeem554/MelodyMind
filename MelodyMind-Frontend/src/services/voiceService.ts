/**
 * Voice service for MelodyMind Talk to DJ feature
 * Handles voice session management and audio processing
 */

import { api } from './api';
import {
  VoiceCapabilities,
  VoiceSessionCreate,
  VoiceSessionResponse,
  VoiceMessageResponse,
  VoiceSessionStatus,
  VoiceSessionEnd,
  VoicePersona,
  AudioFormat,
} from '../types/api';

// ============================================================================
// Voice Service
// ============================================================================

export const voiceService = {
  /**
   * Get voice service capabilities
   * Returns information about available services, supported formats, and personas
   */
  async getCapabilities(): Promise<VoiceCapabilities> {
    return api.get<VoiceCapabilities>('/api/voice/capabilities');
  },

  /**
   * Start a new voice session
   * Creates a session and returns greeting audio
   */
  async startSession(voicePersona: VoicePersona = 'default'): Promise<VoiceSessionResponse> {
    const request: VoiceSessionCreate = {
      voice_persona: voicePersona,
    };
    return api.post<VoiceSessionResponse>('/api/voice/session/start', request);
  },

  /**
   * Send a voice message in an active session
   * Uploads audio, gets transcription and AI response with audio
   * 
   * @param sessionId - The voice session ID
   * @param audioUri - Local URI of the recorded audio file
   * @param audioFormat - Format of the input audio (default: m4a for iOS/Android)
   * @param outputFormat - Desired output audio format (default: mp3)
   */
  async sendVoiceMessage(
    sessionId: string,
    audioUri: string,
    audioFormat: AudioFormat = 'm4a',
    outputFormat: AudioFormat = 'mp3'
  ): Promise<VoiceMessageResponse> {
    console.log('=== voiceService.sendVoiceMessage START ===');
    console.log('Parameters:', {
      sessionId,
      audioUri,
      audioFormat,
      outputFormat,
      endpoint: `/api/voice/session/${sessionId}/message`,
    });
    
    const formData = new FormData();
    
    // Get filename from URI
    const filename = audioUri.split('/').pop() || `audio_${Date.now()}.${audioFormat}`;
    console.log('Audio filename:', filename);
    
    // Determine MIME type
    const mimeTypes: Record<AudioFormat, string> = {
      webm: 'audio/webm',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/x-m4a',
      ogg: 'audio/ogg',
    };
    
    const mimeType = mimeTypes[audioFormat] || 'audio/x-m4a';
    console.log('Using MIME type:', mimeType);
    
    // Append audio file
    formData.append('audio', {
      uri: audioUri,
      type: mimeType,
      name: filename,
    } as unknown as Blob);
    
    formData.append('audio_format', audioFormat);
    formData.append('output_format', outputFormat);

    console.log('Uploading file to backend...');
    const response = await api.uploadFile<VoiceMessageResponse>(
      `/api/voice/session/${sessionId}/message`,
      formData
    );
    
    console.log('Backend response received:', JSON.stringify({
      has_transcript: !!response.transcript,
      has_response_text: !!response.response_text,
      has_response_audio: !!response.response_audio,
      audio_format: response.audio_format,
      has_playlist: !!response.playlist,
      response_audio_length: response.response_audio?.length || 0,
    }, null, 2));
    
    console.log('=== voiceService.sendVoiceMessage END ===');
    return response;
  },

  /**
   * Get the current status of a voice session
   */
  async getSessionStatus(sessionId: string): Promise<VoiceSessionStatus> {
    return api.get<VoiceSessionStatus>(`/api/voice/session/${sessionId}/status`);
  },

  /**
   * End a voice session gracefully
   * Returns session summary and statistics
   */
  async endSession(sessionId: string): Promise<VoiceSessionEnd> {
    return api.post<VoiceSessionEnd>(`/api/voice/session/${sessionId}/end`);
  },

  /**
   * Force delete a voice session (for cleanup/error recovery)
   */
  async deleteSession(sessionId: string): Promise<void> {
    await api.delete(`/api/voice/session/${sessionId}`);
  },

  /**
   * Transcribe audio to text only (no AI response)
   * Useful for chat voice input
   */
  async transcribeAudio(
    audioUri: string,
    audioFormat: AudioFormat = 'm4a'
  ): Promise<{ transcript: string }> {
    console.log('=== voiceService.transcribeAudio START ===');
    
    const formData = new FormData();
    const filename = audioUri.split('/').pop() || `audio_${Date.now()}.${audioFormat}`;
    
    const mimeTypes: Record<AudioFormat, string> = {
      webm: 'audio/webm',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/x-m4a',
      ogg: 'audio/ogg',
    };
    
    formData.append('audio', {
      uri: audioUri,
      type: mimeTypes[audioFormat] || 'audio/x-m4a',
      name: filename,
    } as unknown as Blob);
    
    formData.append('audio_format', audioFormat);
    
    const response = await api.uploadFile<{ transcript: string }>(
      '/api/voice/transcribe',
      formData
    );
    
    console.log('Transcription received:', response.transcript);
    return response;
  },

  /**
   * Decode base64 audio to a playable format
   * Returns a data URI that can be used with Audio API
   */
  decodeAudioBase64(base64Audio: string, format: AudioFormat = 'mp3'): string {
    const mimeTypes: Record<AudioFormat, string> = {
      webm: 'audio/webm',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/x-m4a',
      ogg: 'audio/ogg',
    };
    
    return `data:${mimeTypes[format]};base64,${base64Audio}`;
  },
};

export default voiceService;
