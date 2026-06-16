/**
 * Stem Separation Service for MelodyMind
 * Handles audio/video upload, separation job management, and stem downloads
 */

import { api } from './api';
import { Config } from './config';
import {
  StemSeparationResponse,
  StemStatusResponse,
  StemType,
  OutputFormat,
  SelectedFile,
} from '../types/stemSeparation';

/**
 * Get MIME type from file extension
 */
const getMimeType = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mimeTypes: Record<string, string> = {
    // Audio
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    m4a: 'audio/x-m4a',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
    aac: 'audio/aac',
    // Video
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    avi: 'video/x-msvideo',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
  };
  return mimeTypes[ext] || 'application/octet-stream';
};

export const stemSeparationService = {
  /**
   * Start a stem separation job
   * Uploads the file and returns a job ID for polling
   */
  async startSeparation(
    file: SelectedFile,
    outputFormat: OutputFormat = 'mp3'
  ): Promise<StemSeparationResponse> {
    console.log('=== stemSeparationService.startSeparation START ===');
    console.log('File:', file.name, 'Size:', file.size);

    const formData = new FormData();

    // Append audio/video file
    formData.append('audio', {
      uri: file.uri,
      type: file.mimeType || getMimeType(file.name),
      name: file.name,
    } as unknown as Blob);

    formData.append('output_format', outputFormat);

    console.log('Uploading file to /api/stems/separate...');
    const response = await api.uploadFile<StemSeparationResponse>(
      '/api/stems/separate',
      formData
    );

    console.log('Response:', response);
    console.log('=== stemSeparationService.startSeparation END ===');
    return response;
  },

  /**
   * Poll for job status
   */
  async getStatus(jobId: string): Promise<StemStatusResponse> {
    return api.get<StemStatusResponse>(`/api/stems/status/${jobId}`);
  },

  /**
   * Get download URL for a specific stem
   * Note: This returns a URL that requires authentication headers
   */
  getDownloadUrl(jobId: string, stemType: StemType): string {
    return `${Config.apiUrl}/api/stems/download/${jobId}/${stemType}`;
  },

  /**
   * Get streaming URL for playing a stem
   * Same as download URL - the backend returns audio content
   */
  getStreamUrl(jobId: string, stemType: StemType): string {
    return this.getDownloadUrl(jobId, stemType);
  },

  /**
   * Cleanup job files on the server
   */
  async cleanupJob(jobId: string): Promise<void> {
    await api.delete(`/api/stems/job/${jobId}`);
  },

  /**
   * List all jobs for the current user
   */
  async listJobs(): Promise<StemStatusResponse[]> {
    return api.get<StemStatusResponse[]>('/api/stems/jobs');
  },
};

export default stemSeparationService;
