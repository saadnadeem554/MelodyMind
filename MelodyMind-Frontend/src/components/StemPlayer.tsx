/**
 * StemPlayer Component
 * Displays a single audio stem with playback and download controls
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { StemType, StemFile } from '../types/stemSeparation';
import { WaveformView } from './WaveformView';

interface StemPlayerProps {
  stem: StemFile;
  isPlaying: boolean;
  isLoading: boolean;
  progress: number; // 0-1
  onPlayPause: () => void;
  onDownload: () => void;
  audioUri?: string; // URI for waveform visualization
  onSeek?: (position: number) => void; // Callback for seeking
}

/**
 * Get icon name for each stem type
 */
const getStemIcon = (type: StemType): keyof typeof MaterialCommunityIcons.glyphMap => {
  switch (type) {
    case 'drums':
      return 'drum';
    case 'bass':
      return 'guitar-electric';
    case 'vocals':
      return 'microphone';
    case 'other':
      return 'music-note';
    default:
      return 'music';
  }
};

/**
 * Get display name for each stem type
 */
const getStemName = (type: StemType): string => {
  switch (type) {
    case 'drums':
      return 'Drums';
    case 'bass':
      return 'Bass';
    case 'vocals':
      return 'Vocals';
    case 'other':
      return 'Other';
    default:
      return type;
  }
};

/**
 * Format duration in mm:ss
 */
const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Format file size
 */
const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const StemPlayer: React.FC<StemPlayerProps> = ({
  stem,
  isPlaying,
  isLoading,
  progress,
  onPlayPause,
  onDownload,
  audioUri,
  onSeek,
}) => {
  return (
    <View style={styles.container}>
      {/* Stem Icon and Name */}
      <View style={styles.stemInfo}>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons
            name={getStemIcon(stem.type)}
            size={24}
            color={Colors.primary}
          />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.stemName}>{getStemName(stem.type)}</Text>
          <Text style={styles.stemMeta}>
            {formatDuration(stem.duration_seconds)} • {formatSize(stem.size_bytes)} • {stem.format.toUpperCase()}
          </Text>
        </View>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        {/* Play/Pause Button */}
        <TouchableOpacity
          style={styles.playButton}
          onPress={onPlayPause}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <MaterialCommunityIcons
              name={isPlaying ? 'pause' : 'play'}
              size={24}
              color={Colors.primary}
            />
          )}
        </TouchableOpacity>

        {/* Download Button */}
        <TouchableOpacity style={styles.downloadButton} onPress={onDownload}>
          <MaterialCommunityIcons
            name="download"
            size={22}
            color={Colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* Waveform Visualization */}
      {audioUri && (
        <WaveformView
          audioUri={audioUri}
          stemType={stem.type}
          isPlaying={isPlaying}
          progress={progress}
          duration={stem.duration_seconds}
          onSeek={onSeek}
          backendWaveform={stem.waveform}
        />
      )}

      {/* Progress Bar (shown when playing and no waveform) */}
      {!audioUri && (isPlaying || progress > 0) && (
        <View style={styles.progressContainer}>
          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(progress * 100, 100)}%` },
              ]}
            />
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  stemName: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 2,
  },
  stemMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    right: 16,
    top: 16,
  },
  playButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  downloadButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressContainer: {
    marginTop: 12,
  },
  progressBackground: {
    height: 4,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
});

export default StemPlayer;
