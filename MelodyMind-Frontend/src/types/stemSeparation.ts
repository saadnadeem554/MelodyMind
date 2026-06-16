/**
 * Types for stem separation feature.
 */

export type StemType = 'drums' | 'bass' | 'vocals' | 'other';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type OutputFormat = 'mp3' | 'wav';

export interface StemFile {
  type: StemType;
  format: OutputFormat;
  size_bytes: number;
  duration_seconds: number;
  waveform?: number[]; // Amplitude values from backend (0.0-1.0)
}

export interface StemSeparationResponse {
  job_id: string;
  status: JobStatus;
  message: string;
}

export interface StemStatusResponse {
  job_id: string;
  status: JobStatus;
  progress: number;
  current_step: string;
  stems?: StemFile[];
  error_message?: string;
}

export interface SelectedFile {
  uri: string;
  name: string;
  size: number;
  mimeType?: string;
}
