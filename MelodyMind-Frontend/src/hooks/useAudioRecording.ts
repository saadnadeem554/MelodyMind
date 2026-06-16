/**
 * Custom hook for push-to-talk audio recording
 * Provides a unified interface for recording audio with permissions handling
 */

import { useState, useRef, useCallback } from 'react';
import { Alert, Platform } from 'react-native';
import { Audio } from 'expo-av';

export interface RecordingState {
  isRecording: boolean;
  isPermissionGranted: boolean | null;
  recordingDuration: number;
}

export interface UseAudioRecordingReturn {
  recordingState: RecordingState;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<string | null>;
  cancelRecording: () => Promise<void>;
  requestPermissions: () => Promise<boolean>;
}

/**
 * Hook for managing push-to-talk audio recording
 * Handles permissions, recording lifecycle, and file management
 */
export function useAudioRecording(): UseAudioRecordingReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [isPermissionGranted, setIsPermissionGranted] = useState<boolean | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Request microphone permissions
   */
  const requestPermissions = useCallback(async (): Promise<boolean> => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      setIsPermissionGranted(permission.granted);
      
      if (!permission.granted) {
        Alert.alert(
          'Permission Required',
          'Microphone access is required to use the Talk to DJ feature. Please enable it in your device settings.',
          [{ text: 'OK' }]
        );
      }
      
      return permission.granted;
    } catch (error) {
      console.error('Failed to request permissions:', error);
      setIsPermissionGranted(false);
      return false;
    }
  }, []);

  /**
   * Start recording audio
   */
  const startRecording = useCallback(async (): Promise<void> => {
    try {
      // Request permissions if not already granted
      if (isPermissionGranted === null || isPermissionGranted === false) {
        const granted = await requestPermissions();
        if (!granted) {
          return;
        }
      }

      // Configure audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      // Create and start recording
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync({
        ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 44100,
          numberOfChannels: 1,
          bitRate: 128000,
        },
        ios: {
          extension: '.m4a',
          outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
          audioQuality: Audio.IOSAudioQuality.HIGH,
          sampleRate: 44100,
          numberOfChannels: 1,
          bitRate: 128000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          mimeType: 'audio/webm',
          bitsPerSecond: 128000,
        },
      });
      
      await recording.startAsync();
      recordingRef.current = recording;
      setIsRecording(true);
      setRecordingDuration(0);

      // Start duration tracking
      durationIntervalRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);

      console.log('Recording started');
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Could not start recording. Please try again.');
      setIsRecording(false);
    }
  }, [isPermissionGranted, requestPermissions]);

  /**
   * Stop recording and return the file URI
   */
  const stopRecording = useCallback(async (): Promise<string | null> => {
    try {
      const recording = recordingRef.current;
      if (!recording) {
        console.warn('No active recording to stop');
        return null;
      }

      // Clear duration interval
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }

      // Stop and get URI
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      
      // Reset audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      recordingRef.current = null;
      setIsRecording(false);
      setRecordingDuration(0);

      console.log('Recording stopped, URI:', uri);
      return uri;
    } catch (error) {
      console.error('Failed to stop recording:', error);
      setIsRecording(false);
      setRecordingDuration(0);
      return null;
    }
  }, []);

  /**
   * Cancel recording without returning URI
   */
  const cancelRecording = useCallback(async (): Promise<void> => {
    try {
      const recording = recordingRef.current;
      if (!recording) {
        return;
      }

      // Clear duration interval
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }

      await recording.stopAndUnloadAsync();
      
      // Reset audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      recordingRef.current = null;
      setIsRecording(false);
      setRecordingDuration(0);

      console.log('Recording cancelled');
    } catch (error) {
      console.error('Failed to cancel recording:', error);
      setIsRecording(false);
      setRecordingDuration(0);
    }
  }, []);

  return {
    recordingState: {
      isRecording,
      isPermissionGranted,
      recordingDuration,
    },
    startRecording,
    stopRecording,
    cancelRecording,
    requestPermissions,
  };
}
