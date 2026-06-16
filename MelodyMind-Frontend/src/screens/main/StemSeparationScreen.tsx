/**
 * Stem Separation Screen
 * Allows users to upload audio/video files and separate them into stems
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system/next';
import * as Sharing from 'expo-sharing';
import { Audio } from 'expo-av';

import { Colors } from '../../constants/colors';
import { StemPlayer } from '../../components/StemPlayer';
import { stemSeparationService } from '../../services/stemSeparationService';
import {
  StemFile,
  StemType,
  SelectedFile,
  JobStatus,
} from '../../types/stemSeparation';
import { showAlert } from '../../components/CustomAlert';
import { api } from '../../services/api';
import { Config } from '../../services/config';

interface StemSeparationScreenProps {
  navigation: any;
}

type ScreenStatus = 'idle' | 'uploading' | 'processing' | 'completed' | 'error';

const POLL_INTERVAL = 2000; // 2 seconds
const MAX_POLL_TIME = 600000; // 10 minutes

export default function StemSeparationScreen({ navigation }: StemSeparationScreenProps) {
  // State
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [status, setStatus] = useState<ScreenStatus>('idle');
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');
  const [stems, setStems] = useState<StemFile[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Output format is always mp3
  const outputFormat = 'mp3';

  // Audio playback state
  const [playingIndex, setPlayingIndex] = useState<number>(-1);
  const [playbackProgress, setPlaybackProgress] = useState<number[]>([0, 0, 0, 0]);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean[]>([false, false, false, false]);
  const [audioUris, setAudioUris] = useState<string[]>([]);
  const soundRef = useRef<Audio.Sound | null>(null);
  const pollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollTimeoutRef.current) {
        clearTimeout(pollTimeoutRef.current);
      }
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  /**
   * Handle file selection
   */
  const handleSelectFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'audio/*',
          'video/mp4',
          'video/quicktime',
          'video/x-msvideo',
          'video/webm',
        ],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedFile({
          uri: asset.uri,
          name: asset.name,
          size: asset.size || 0,
          mimeType: asset.mimeType,
        });
        // Reset state when new file selected
        setStatus('idle');
        setError(null);
        setStems([]);
        setJobId(null);
      }
    } catch (err) {
      console.error('Error picking file:', err);
      showAlert('Error', 'Failed to select file');
    }
  };

  /**
   * Start stem separation
   */
  const handleStartSeparation = async () => {
    if (!selectedFile) {
      showAlert('Error', 'Please select a file first');
      return;
    }

    setStatus('uploading');
    setProgress(0);
    setCurrentStep('Uploading file...');
    setError(null);

    try {
      // Start separation job
      const response = await stemSeparationService.startSeparation(
        selectedFile,
        outputFormat
      );

      setJobId(response.job_id);
      setStatus('processing');

      // Start polling for status
      pollJobStatus(response.job_id);
    } catch (err: any) {
      console.error('Error starting separation:', err);
      setStatus('error');
      setError(err.detail || 'Failed to start separation');
    }
  };

  /**
   * Poll for job status
   */
  const pollJobStatus = async (jobId: string) => {
    const startTime = Date.now();

    const poll = async () => {
      if (Date.now() - startTime > MAX_POLL_TIME) {
        setStatus('error');
        setError('Processing timeout. Please try again.');
        return;
      }

      try {
        const statusResponse = await stemSeparationService.getStatus(jobId);

        setProgress(statusResponse.progress);
        setCurrentStep(statusResponse.current_step);

        if (statusResponse.status === 'completed' && statusResponse.stems) {
          setStems(statusResponse.stems);
          setStatus('completed');
          return;
        }

        if (statusResponse.status === 'failed') {
          setStatus('error');
          setError(statusResponse.error_message || 'Separation failed');
          return;
        }

        // Continue polling
        pollTimeoutRef.current = setTimeout(poll, POLL_INTERVAL);
      } catch (err: any) {
        console.error('Error polling status:', err);
        setStatus('error');
        setError(err.detail || 'Failed to get job status');
      }
    };

    poll();
  };

  /**
   * Handle seek when user taps on waveform
   */
  const handleSeek = async (index: number, position: number) => {
    if (!soundRef.current || playingIndex !== index) return;

    try {
      const status = await soundRef.current.getStatusAsync();
      if (status.isLoaded && status.durationMillis) {
        const seekPosition = position * status.durationMillis;
        await soundRef.current.setPositionAsync(seekPosition);
      }
    } catch (err) {
      console.error('Error seeking:', err);
    }
  };

  /**
   * Handle stem playback
   */
  const handlePlayPause = async (index: number) => {
    // Get stem type directly from the stems array to match backend order
    const stemType = stems[index].type;

    // If already playing this stem, stop it
    if (playingIndex === index) {
      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
      setPlayingIndex(-1);
      setPlaybackProgress(prev => {
        const updated = [...prev];
        updated[index] = 0;
        return updated;
      });
      return;
    }

    // Stop any currently playing audio
    if (soundRef.current) {
      await soundRef.current.stopAsync();
      await soundRef.current.unloadAsync();
      soundRef.current = null;
    }
    setPlayingIndex(-1);

    // Set loading state
    setIsLoadingAudio(prev => {
      const updated = [...prev];
      updated[index] = true;
      return updated;
    });

    try {
      // Get the download URL and fetch with auth
      const downloadUrl = stemSeparationService.getDownloadUrl(jobId!, stemType);

      // Download the file first (needed because the URL requires authentication)
      const localFile = new File(Paths.cache, `${stemType}_${jobId}.${outputFormat}`);

      // Check if already cached
      if (!localFile.exists) {
        // Need to download with auth token
        // For now, we'll use a workaround by downloading via the API
        const response = await fetch(downloadUrl, {
          headers: {
            'Authorization': `Bearer ${await getAuthToken()}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to download stem');
        }

        const blob = await response.blob();
        const reader = new FileReader();

        await new Promise<void>((resolve, reject) => {
          reader.onload = async () => {
            const base64 = (reader.result as string).split(',')[1];
            await localFile.write(base64, { encoding: 'base64' });
            resolve();
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }

      // Store the audio URI for waveform visualization
      setAudioUris(prev => {
        const updated = [...prev];
        updated[index] = localFile.uri;
        return updated;
      });

      // Load and play the audio
      const { sound } = await Audio.Sound.createAsync(
        { uri: localFile.uri },
        { shouldPlay: true },
        (status) => {
          if (status.isLoaded) {
            const prog = status.positionMillis / (status.durationMillis || 1);
            setPlaybackProgress(prev => {
              const updated = [...prev];
              updated[index] = prog;
              return updated;
            });

            if (status.didJustFinish) {
              setPlayingIndex(-1);
              setPlaybackProgress(prev => {
                const updated = [...prev];
                updated[index] = 0;
                return updated;
              });
            }
          }
        }
      );

      soundRef.current = sound;
      setPlayingIndex(index);
    } catch (err) {
      console.error('Error playing audio:', err);
      showAlert('Error', 'Failed to play audio');
    } finally {
      setIsLoadingAudio(prev => {
        const updated = [...prev];
        updated[index] = false;
        return updated;
      });
    }
  };

  /**
   * Get auth token from secure storage
   */
  const getAuthToken = async (): Promise<string> => {
    const SecureStore = require('expo-secure-store');
    return await SecureStore.getItemAsync('auth_token') || '';
  };

  /**
   * Handle stem download
   */
  const handleDownloadStem = async (stemType: StemType) => {
    if (!jobId) return;

    try {
      const downloadUrl = stemSeparationService.getDownloadUrl(jobId, stemType);
      const filename = `${stemType}.${outputFormat}`;
      const localFile = new File(Paths.cache, filename);

      // Download with auth
      const response = await fetch(downloadUrl, {
        headers: {
          'Authorization': `Bearer ${await getAuthToken()}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to download');
      }

      const blob = await response.blob();
      const reader = new FileReader();

      await new Promise<void>((resolve, reject) => {
        reader.onload = async () => {
          const base64 = (reader.result as string).split(',')[1];
          await localFile.write(base64, { encoding: 'base64' });
          resolve();
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      // Share the file
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(localFile.uri);
      } else {
        showAlert('Success', `File saved to: ${localFile.uri}`);
      }
    } catch (err) {
      console.error('Error downloading stem:', err);
      showAlert('Error', 'Failed to download stem');
    }
  };

  /**
   * Reset to upload another file
   */
  const handleReset = () => {
    setSelectedFile(null);
    setStatus('idle');
    setJobId(null);
    setProgress(0);
    setCurrentStep('');
    setStems([]);
    setError(null);
    setPlayingIndex(-1);
    setAudioUris([]);

    if (soundRef.current) {
      soundRef.current.unloadAsync();
      soundRef.current = null;
    }
  };

  /**
   * Format file size
   */
  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>S T E M   S E P A R A T I O N</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {/* File Selection */}
          {status === 'idle' && (
            <>
              <TouchableOpacity style={styles.uploadArea} onPress={handleSelectFile}>
                <MaterialCommunityIcons
                  name={selectedFile ? 'file-music' : 'cloud-upload'}
                  size={48}
                  color={Colors.textSecondary}
                />
                <Text style={styles.uploadTitle}>
                  {selectedFile ? selectedFile.name : 'Select Audio or Video'}
                </Text>
                <Text style={styles.uploadSubtitle}>
                  {selectedFile
                    ? formatSize(selectedFile.size)
                    : 'Tap to choose a file'}
                </Text>
              </TouchableOpacity>

              {/* Start Button */}
              {selectedFile && (
                <TouchableOpacity
                  style={styles.startButton}
                  onPress={handleStartSeparation}
                >
                  <MaterialCommunityIcons name="music-box-multiple" size={24} color={Colors.background} />
                  <Text style={styles.startButtonText}>Start Separation</Text>
                </TouchableOpacity>
              )}
            </>
          )}

          {/* Processing State */}
          {(status === 'uploading' || status === 'processing') && (
            <View style={styles.processingContainer}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.processingTitle}>
                {status === 'uploading' ? 'Uploading...' : 'Processing...'}
              </Text>
              <Text style={styles.processingStep}>{currentStep}</Text>

              {/* Progress Bar */}
              <View style={styles.progressBarContainer}>
                <View style={styles.progressBarBackground}>
                  <View
                    style={[
                      styles.progressBarFill,
                      { width: `${progress}%` },
                    ]}
                  />
                </View>
                <Text style={styles.progressText}>{progress}%</Text>
              </View>

              <Text style={styles.processingHint}>
                This may take a few minutes depending on the file size
              </Text>
            </View>
          )}

          {/* Error State */}
          {status === 'error' && (
            <View style={styles.errorContainer}>
              <MaterialCommunityIcons name="alert-circle" size={48} color={Colors.error} />
              <Text style={styles.errorTitle}>Separation Failed</Text>
              <Text style={styles.errorMessage}>{error}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={handleReset}>
                <Text style={styles.retryButtonText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Results */}
          {status === 'completed' && stems.length > 0 && (
            <View style={styles.resultsContainer}>
              <Text style={styles.resultsTitle}>Separation Complete</Text>
              <Text style={styles.resultsSubtitle}>
                Your audio has been separated into {stems.length} stems
              </Text>

              {/* Stem Players */}
              {stems.map((stem, index) => (
                <StemPlayer
                  key={stem.type}
                  stem={stem}
                  isPlaying={playingIndex === index}
                  isLoading={isLoadingAudio[index]}
                  progress={playbackProgress[index]}
                  onPlayPause={() => handlePlayPause(index)}
                  onDownload={() => handleDownloadStem(stem.type)}
                  audioUri={audioUris[index]}
                  onSeek={(position) => handleSeek(index, position)}
                />
              ))}

              {/* New File Button */}
              <TouchableOpacity style={styles.newFileButton} onPress={handleReset}>
                <Text style={styles.newFileButtonText}>Separate Another File</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '300',
    color: Colors.text,
    letterSpacing: 4,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
  },
  uploadArea: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
    marginTop: 16,
    textAlign: 'center',
  },
  uploadSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  startButton: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    gap: 8,
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.background,
  },
  processingContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  processingTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.text,
    marginTop: 24,
  },
  processingStep: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  progressBarContainer: {
    width: '100%',
    marginTop: 32,
    alignItems: 'center',
  },
  progressBarBackground: {
    width: '100%',
    height: 8,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  processingHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 24,
    textAlign: 'center',
  },
  errorContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.error,
    marginTop: 16,
  },
  errorMessage: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginTop: 24,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  retryButtonText: {
    fontSize: 16,
    color: Colors.text,
  },
  resultsContainer: {
    paddingBottom: 40,
  },
  resultsTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 8,
  },
  resultsSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 24,
  },
  newFileButton: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  newFileButtonText: {
    fontSize: 16,
    color: Colors.text,
  },
});
