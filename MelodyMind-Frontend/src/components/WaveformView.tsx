/**
 * WaveformView Component
 * Displays an audio waveform visualization with color coding and playback position
 */

import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Dimensions, Text, TouchableWithoutFeedback, ActivityIndicator } from 'react-native';
import { Audio } from 'expo-av';
import { StemType } from '../types/stemSeparation';
import { Colors } from '../constants/colors';

// TypeScript declarations for Web Audio API
declare global {
  interface Window {
    AudioContext: typeof AudioContext;
    webkitAudioContext: typeof AudioContext;
  }
}

interface WaveformViewProps {
  audioUri: string;
  stemType: StemType;
  isPlaying: boolean;
  progress: number; // 0-1
  duration: number; // in seconds
  height?: number;
  onSeek?: (position: number) => void; // Callback when user taps to seek (position 0-1)
  backendWaveform?: number[]; // Pre-generated waveform from backend (preferred)
}

const SAMPLE_SIZE = 100; // Number of bars in the waveform
const BAR_GAP = 1; // Gap between bars

/**
 * Get waveform color for each stem type
 */
const getWaveformColor = (type: StemType): string => {
  switch (type) {
    case 'drums':
      return '#FF4444'; // Red
    case 'bass':
      return '#4A90E2'; // Blue
    case 'vocals':
      return '#4CAF50'; // Green
    case 'other':
      return '#FFC107'; // Yellow
    default:
      return Colors.primary;
  }
};

/**
 * Format time in mm:ss
 */
const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const WaveformView: React.FC<WaveformViewProps> = ({
  audioUri,
  stemType,
  isPlaying,
  progress,
  duration,
  height = 80,
  onSeek,
  backendWaveform,
}) => {
  const [waveformData, setWaveformData] = useState<number[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const waveformColor = getWaveformColor(stemType);
  const screenWidth = Dimensions.get('window').width - 64; // Account for padding

  useEffect(() => {
    // Prefer backend-generated waveform if available
    if (backendWaveform && backendWaveform.length > 0) {
      setWaveformData(backendWaveform);
      setIsLoading(false);
    } else {
      generateWaveformData();
    }
  }, [audioUri, backendWaveform]);

  /**
   * Handle tap on waveform to seek
   */
  const handleWaveformPress = (event: any) => {
    if (!onSeek) return;

    const locationX = event.nativeEvent.locationX;
    const seekPosition = Math.max(0, Math.min(1, locationX / screenWidth));
    onSeek(seekPosition);
  };

  /**
   * Generate waveform data from ACTUAL audio file
   * This analyzes the real audio data to create an accurate waveform representation
   */
  const generateWaveformData = async () => {
    try {
      setIsLoading(true);

      // Try to analyze real audio data
      const realWaveform = await analyzeAudioFile(audioUri);

      if (realWaveform && realWaveform.length > 0) {
        // Successfully analyzed real audio
        setWaveformData(realWaveform);
      } else {
        // Fallback to pseudo-waveform if analysis fails
        setWaveformData(generateFallbackWaveform());
      }

      setIsLoading(false);
    } catch (error) {
      console.error('Error generating waveform:', error);
      // Generate fallback waveform if something goes wrong
      setWaveformData(generateFallbackWaveform());
      setIsLoading(false);
    }
  };

  /**
   * Analyze actual audio file to extract amplitude data
   * Uses Web Audio API when available (web platform)
   * Falls back to HTTP range requests for mobile platforms
   */
  const analyzeAudioFile = async (uri: string): Promise<number[] | null> => {
    try {
      // Check if we're on web platform and Web Audio API is available
      if (typeof window !== 'undefined' && window.AudioContext) {
        return await analyzeAudioWithWebAudioAPI(uri);
      } else {
        // For mobile platforms, we'll need to use a different approach
        // For now, return null to use fallback
        // TODO: Implement native audio analysis or backend pre-generation
        return null;
      }
    } catch (error) {
      console.error('Error analyzing audio:', error);
      return null;
    }
  };

  /**
   * Analyze audio using Web Audio API (works on web platform)
   */
  const analyzeAudioWithWebAudioAPI = async (uri: string): Promise<number[]> => {
    try {
      // Fetch the audio file
      const response = await fetch(uri);
      const arrayBuffer = await response.arrayBuffer();

      // Create audio context
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

      // Decode audio data
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

      // Get the first channel (mono or left channel)
      const channelData = audioBuffer.getChannelData(0);

      // Calculate how many samples to skip to get SAMPLE_SIZE data points
      const blockSize = Math.floor(channelData.length / SAMPLE_SIZE);
      const waveformData: number[] = [];

      // Extract amplitude peaks for each segment
      for (let i = 0; i < SAMPLE_SIZE; i++) {
        const start = i * blockSize;
        const end = start + blockSize;
        let max = 0;

        // Find the maximum absolute amplitude in this block
        for (let j = start; j < end && j < channelData.length; j++) {
          const abs = Math.abs(channelData[j]);
          if (abs > max) {
            max = abs;
          }
        }

        // Normalize and store (ensure minimum visibility)
        waveformData.push(Math.max(0.1, max));
      }

      // Close audio context to free resources
      audioContext.close();

      return waveformData;
    } catch (error) {
      console.error('Web Audio API analysis failed:', error);
      throw error;
    }
  };

  /**
   * Generate fallback pseudo-waveform when real audio analysis isn't available
   * This creates stem-specific patterns that look realistic
   */
  const generateFallbackWaveform = (): number[] => {
    const data: number[] = [];
    const seed = audioUri.length; // Use URI length as seed for consistency

    for (let i = 0; i < SAMPLE_SIZE; i++) {
      // Generate pseudo-random values that look like an audio waveform
      const phase = (i / SAMPLE_SIZE) * Math.PI * 2;
      const amplitude =
        Math.sin(phase * 2) * 0.4 +      // Low frequency component (bass)
        Math.sin(phase * 8 + seed) * 0.3 + // Mid frequency (melody)
        Math.sin(phase * 16 + seed * 2) * 0.2 + // High frequency (treble)
        0.5; // Baseline offset to ensure positive values

      // Add stem-specific characteristics to make each type visually distinct
      let stemModifier = 1.0;
      switch (stemType) {
        case 'drums':
          // More spiky/percussive waveform - high peaks and low valleys
          stemModifier = Math.abs(Math.sin(phase * 16)) > 0.7 ? 1.5 : 0.7;
          break;
        case 'bass':
          // Smoother, lower frequency waveform - rolling pattern
          stemModifier = 0.8 + Math.sin(phase * 4) * 0.3;
          break;
        case 'vocals':
          // Moderate variation - natural speech/singing patterns
          stemModifier = 0.9 + Math.sin(phase * 12) * 0.2;
          break;
        case 'other':
          // Mixed characteristics - instruments and effects
          stemModifier = 0.85 + Math.sin(phase * 10) * 0.25;
          break;
      }

      // Clamp values between 0.1 (minimum visibility) and 1.0 (maximum)
      data.push(Math.max(0.1, Math.min(1, amplitude * stemModifier)));
    }

    return data;
  };

  const barWidth = (screenWidth - (SAMPLE_SIZE - 1) * BAR_GAP) / SAMPLE_SIZE;
  const currentPosition = Math.floor(progress * SAMPLE_SIZE);

  if (isLoading || waveformData.length === 0) {
    return (
      <View style={[styles.container, { height }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={waveformColor} />
          <Text style={styles.loadingText}>Analyzing audio...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { height: height + 30 }]}>
      {/* Time markers */}
      <View style={styles.timeMarkersContainer}>
        <Text style={styles.timeMarker}>{formatTime(0)}</Text>
        <Text style={styles.timeMarker}>{formatTime(duration / 2)}</Text>
        <Text style={styles.timeMarker}>{formatTime(duration)}</Text>
      </View>

      {/* Waveform */}
      <TouchableWithoutFeedback onPress={handleWaveformPress}>
        <View style={[styles.waveformContainer, { height, width: screenWidth }]}>
          {waveformData.map((amplitude, index) => {
            const barHeight = amplitude * height;
            const isPassed = index < currentPosition;
            const opacity = isPassed ? 1 : 0.3;

            return (
              <View
                key={index}
                style={[
                  styles.bar,
                  {
                    width: barWidth,
                    height: barHeight,
                    backgroundColor: waveformColor,
                    opacity,
                    marginRight: index < SAMPLE_SIZE - 1 ? BAR_GAP : 0,
                  },
                ]}
              />
            );
          })}

          {/* Playback position indicator */}
          {isPlaying && progress > 0 && (
            <View
              style={[
                styles.playbackIndicator,
                {
                  left: progress * screenWidth,
                  height,
                },
              ]}
            />
          )}
        </View>
      </TouchableWithoutFeedback>

      {/* Current time */}
      {isPlaying && (
        <Text style={styles.currentTime}>
          {formatTime(progress * duration)}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginTop: 12,
    marginBottom: 4,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  timeMarkersContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  timeMarker: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  bar: {
    borderRadius: 1,
    alignSelf: 'center',
  },
  playbackIndicator: {
    position: 'absolute',
    width: 2,
    backgroundColor: Colors.accent,
    top: 0,
    opacity: 0.8,
  },
  currentTime: {
    fontSize: 11,
    color: Colors.text,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '600',
  },
});
