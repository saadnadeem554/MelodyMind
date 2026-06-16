/**
 * SpotifyRemotePlayer - In-app Spotify control without leaving the app
 * 
 * This component controls Spotify playback via the Web API.
 * Spotify runs in the background while the user stays in MelodyMind.
 * 
 * IMPORTANT: User must have Spotify app open and active for playback to work.
 * 
 * Key Features:
 * - Control playback (play, pause, resume, skip) via Web API
 * - Track current playback state
 * - Display mini player with album art and controls
 * - No deep links - stays 100% in-app
 */
import React, { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Dimensions,
  AppState,
  AppStateStatus,
  Animated,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spotifyService, SpotifyPlayerState } from '../services/spotifyService';
import { Colors } from '../constants/colors';

// Define additional colors needed for this component
const colors = {
  ...Colors,
  cardBg: Colors.surface,
  textLight: Colors.text,
  textMuted: Colors.textSecondary,
  spotify: '#1DB954', // Spotify green
};

const { width } = Dimensions.get('window');

// ============================================================================
// Types
// ============================================================================

export interface SpotifyRemotePlayerRef {
  /** Start playing a track by URI */
  play: (trackUri: string) => Promise<boolean>;
  /** Pause current playback */
  pause: () => Promise<void>;
  /** Resume playback */
  resume: () => Promise<void>;
  /** Skip to next track */
  next: () => Promise<void>;
  /** Skip to previous track */
  previous: () => Promise<void>;
  /** Get current player state */
  getState: () => SpotifyPlayerState | null;
  /** Refresh player state from Spotify */
  refreshState: () => Promise<SpotifyPlayerState | null>;
  /** Explicitly show the player (clears dismissed state) */
  show: () => void;
}

export interface SpotifyRemotePlayerProps {
  /** Whether the player should poll for state updates */
  pollState?: boolean;
  /** Polling interval in ms (default: 5000) */
  pollInterval?: number;
  /** Called when playback state changes */
  onStateChange?: (state: SpotifyPlayerState) => void;
  /** Called when a track starts playing */
  onTrackStart?: (state: SpotifyPlayerState) => void;
  /** Called when a track ends */
  onTrackEnd?: () => void;
  /** Called on error */
  onError?: (error: string) => void;
  /** Whether to show the mini player UI */
  showPlayer?: boolean;
  /** Called when user dismisses the player via drag or X button */
  onDismiss?: () => void;
  /** Style for the container */
  style?: object;
  /** Auto-show when background playback detected */
  autoShowOnBackgroundPlayback?: boolean;
  /** Callback when background playback is detected */
  onBackgroundPlaybackDetected?: (state: SpotifyPlayerState) => void;
}

// ============================================================================
// Component
// ============================================================================

export const SpotifyRemotePlayer = forwardRef<SpotifyRemotePlayerRef, SpotifyRemotePlayerProps>(
  (
    {
      pollState = true,
      pollInterval = 3000, // 3 seconds - responsive but not too aggressive
      onStateChange,
      onTrackStart,
      onTrackEnd,
      onError,
      showPlayer = true,
      onDismiss,
      style,
      autoShowOnBackgroundPlayback = true,
      onBackgroundPlaybackDetected,
    },
    ref
  ) => {
    const [playerState, setPlayerState] = useState<SpotifyPlayerState | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isExpanded, setIsExpanded] = useState(false); // Collapsed mini pill vs expanded
    const [isDismissed, setIsDismissed] = useState(false); // User dismissed the player
    const dismissedTrackUriRef = useRef<string | null>(null); // Track which song was dismissed
    
    // Get screen dimensions for positioning
    const screenHeight = Dimensions.get('window').height;
    
    // Local progress interpolation state
    // This provides smooth progress updates between polls
    const [displayProgress, setDisplayProgress] = useState(0);
    const lastPollTimeRef = useRef<number>(Date.now());
    const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
    
    const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const lastTrackUriRef = useRef<string | null>(null);
    const wasPlayingRef = useRef(false);
    const appInitiatedPlayRef = useRef(false); // Track if we initiated playback
    const appStateRef = useRef(AppState.currentState);
    const consecutiveErrorsRef = useRef(0);
    const isPausedDueToErrorsRef = useRef(false);
    const maxConsecutiveErrors = 3; // Pause polling after 3 consecutive errors
    
    // Optimistic update lock - prevents flicker from stale API responses
    const optimisticLockRef = useRef<{ lockedUntil: number; isPlaying: boolean | null }>({ 
      lockedUntil: 0, 
      isPlaying: null 
    });

    // Fetch current player state from Spotify
    const fetchPlayerState = useCallback(async (): Promise<SpotifyPlayerState | null> => {
      // Skip if we're paused due to too many errors
      if (isPausedDueToErrorsRef.current) {
        return null;
      }
      
      try {
        const state = await spotifyService.getPlayerState();
        
        // Check if we're in an optimistic lock period
        const now = Date.now();
        const lock = optimisticLockRef.current;
        if (now < lock.lockedUntil && lock.isPlaying !== null) {
          // During lock period, only accept state that matches our optimistic expectation
          if (state.is_playing !== lock.isPlaying) {
            // API returned stale data, keep optimistic state but update other fields
            setPlayerState((prev) => prev ? {
              ...state,
              is_playing: lock.isPlaying!,
            } : state);
            return state;
          }
          // State matches expectation, clear lock
          optimisticLockRef.current = { lockedUntil: 0, isPlaying: null };
        }
        
        setPlayerState(state);
        setError(null);
        consecutiveErrorsRef.current = 0; // Reset error count on success
        
        // Sync displayed progress with actual progress from Spotify
        setDisplayProgress(state.progress_ms);
        lastPollTimeRef.current = Date.now();
        
        // Detect track changes
        if (state.track_uri && state.track_uri !== lastTrackUriRef.current) {
          const previousTrackUri = lastTrackUriRef.current;
          lastTrackUriRef.current = state.track_uri;
          onTrackStart?.(state);
          
          // Detect background playback (new track started that we didn't initiate)
          // Show player if:
          // 1. We didn't initiate this playback (appInitiatedPlayRef is false)
          // 2. Auto-show is enabled
          // 3. This is a different track than the one user dismissed
          const isNewExternalPlayback = !appInitiatedPlayRef.current && state.is_playing;
          const wasDismissedTrack = dismissedTrackUriRef.current === state.track_uri;
          
          if (isNewExternalPlayback && autoShowOnBackgroundPlayback && !wasDismissedTrack) {
            console.log('Background playback detected, showing player');
            setIsDismissed(false);
            dismissedTrackUriRef.current = null; // Clear dismissed track
            onBackgroundPlaybackDetected?.(state);
          }
          
          // Reset app-initiated flag after we've seen the track change
          appInitiatedPlayRef.current = false;
        }
        
        // Detect track end (was playing, now not playing, no new track)
        if (wasPlayingRef.current && !state.is_playing && !state.track_uri) {
          onTrackEnd?.();
        }
        
        wasPlayingRef.current = state.is_playing;
        onStateChange?.(state);
        
        return state;
      } catch (err: any) {
        consecutiveErrorsRef.current++;
        
        // Only log the first error, not repeated ones
        if (consecutiveErrorsRef.current === 1) {
          console.log('Spotify player state fetch failed (will retry silently):', err.message);
        }
        
        // Pause polling if too many consecutive errors
        if (consecutiveErrorsRef.current >= maxConsecutiveErrors) {
          isPausedDueToErrorsRef.current = true;
          console.log('Spotify polling paused after', maxConsecutiveErrors, 'errors. Will resume on next user action.');
          // Only call onError once when we pause
          onError?.('Spotify connection issue - will retry when needed');
        }
        
        return null;
      }
    }, [onStateChange, onTrackStart, onTrackEnd, onError]);

    // Resume polling (called after successful user action)
    const resumePolling = useCallback(() => {
      isPausedDueToErrorsRef.current = false;
      consecutiveErrorsRef.current = 0;
    }, []);

    // Local progress interpolation - updates every second when playing
    // This provides smooth progress updates between API polls
    useEffect(() => {
      // Clear any existing interval
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }

      // Only run interpolation when playing
      if (!playerState?.is_playing) {
        return;
      }

      // Start a 1-second interval to update progress
      progressIntervalRef.current = setInterval(() => {
        setDisplayProgress((prev) => {
          // Calculate new progress based on time elapsed since last poll
          const newProgress = prev + 1000;
          
          // Don't exceed track duration
          if (playerState?.duration_ms && newProgress >= playerState.duration_ms) {
            return playerState.duration_ms;
          }
          
          return newProgress;
        });
      }, 1000);

      return () => {
        if (progressIntervalRef.current) {
          clearInterval(progressIntervalRef.current);
          progressIntervalRef.current = null;
        }
      };
    }, [playerState?.is_playing, playerState?.duration_ms]);

    // Start polling when app is active
    useEffect(() => {
      if (!pollState) return;

      const startPolling = () => {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = setInterval(fetchPlayerState, pollInterval);
        // Initial fetch
        fetchPlayerState();
      };

      const stopPolling = () => {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
      };

      // Handle app state changes - pause polling when in background
      const handleAppStateChange = (nextAppState: AppStateStatus) => {
        if (appStateRef.current.match(/inactive|background/) && nextAppState === 'active') {
          // App came to foreground - resume polling and fetch state
          startPolling();
        } else if (nextAppState.match(/inactive|background/)) {
          // App went to background - stop polling
          stopPolling();
        }
        appStateRef.current = nextAppState;
      };

      const subscription = AppState.addEventListener('change', handleAppStateChange);
      startPolling();

      return () => {
        stopPolling();
        subscription.remove();
      };
    }, [pollState, pollInterval, fetchPlayerState]);

    // Try to activate a Spotify device if none is active
    const tryActivateDevice = useCallback(async (): Promise<boolean> => {
      try {
        console.log('SpotifyRemotePlayer: Checking for available devices...');
        const devicesResponse = await spotifyService.getDevices();
        const devices = devicesResponse.devices || [];
        
        if (devices.length === 0) {
          console.log('No Spotify devices found');
          return false;
        }

        // Find an active device first
        const activeDevice = devices.find((d: any) => d.is_active);
        if (activeDevice) {
          console.log('Found active device:', activeDevice.name);
          return true;
        }

        // Transfer playback to the first available device
        const targetDevice = devices[0];
        console.log('Transferring playback to device:', targetDevice.name);
        await spotifyService.transferPlayback(targetDevice.id, false);
        
        // Wait for transfer
        await new Promise(resolve => setTimeout(resolve, 1000));
        return true;
      } catch (error) {
        console.error('Failed to activate device:', error);
        return false;
      }
    }, []);

    // Play a track by URI - optimized for speed with fast fallback
    const play = useCallback(async (trackUri: string): Promise<boolean> => {
      setIsLoading(true);
      setError(null);
      resumePolling();
      
      // Mark that we initiated this playback (not external)
      appInitiatedPlayRef.current = true;
      
      // Clear dismissed state when we explicitly play a new track
      setIsDismissed(false);
      dismissedTrackUriRef.current = null;
      
      // Reset display progress for new track
      setDisplayProgress(0);
      lastPollTimeRef.current = Date.now();
      
      try {
        // Normalize the URI
        let uri = trackUri;
        if (!uri.startsWith('spotify:')) {
          uri = `spotify:track:${uri}`;
        }
        
        // Strategy 1: Try ultra-fast play (uses cached token, pooled connections)
        const fastSuccess = await spotifyService.fastPlayTrack(uri);
        if (fastSuccess) {
          console.log('Started playback via fast API');
          // Don't wait for state fetch - do it in background
          fetchPlayerState();
          setIsLoading(false);
          return true;
        }
        
        // Strategy 2: Try regular Web API (handles token refresh if needed)
        try {
          await spotifyService.playTrack(uri);
          console.log('Started playback via regular API');
          fetchPlayerState();
          setIsLoading(false);
          return true;
        } catch (apiError: any) {
          console.log('Regular API failed, trying to activate device...');
        }

        // Strategy 3: Try to activate a device and retry
        const deviceActivated = await tryActivateDevice();
        if (deviceActivated) {
          try {
            console.log('Device activated, retrying playback...');
            await spotifyService.playTrack(uri);
            fetchPlayerState();
            setIsLoading(false);
            return true;
          } catch (retryError: any) {
            console.error('Playback failed after device activation:', retryError.message);
          }
        }

        // All strategies failed
        setError('No active Spotify device. Open Spotify and try again.');
        setIsLoading(false);
        return false;
        
      } catch (err: any) {
        console.error('Error playing track:', err);
        setError(err.message || 'Failed to play track');
        onError?.(err.message || 'Failed to play track');
        setIsLoading(false);
        return false;
      }
    }, [fetchPlayerState, onError, resumePolling, tryActivateDevice]);

    // Playback controls - with optimistic updates for responsiveness
    const pause = useCallback(async () => {
      resumePolling();
      // Optimistic update - show paused immediately
      if (playerState) {
        setPlayerState({ ...playerState, is_playing: false });
        // Lock for 1.5 seconds to prevent flicker from stale API responses
        optimisticLockRef.current = { 
          lockedUntil: Date.now() + 1500, 
          isPlaying: false 
        };
      }
      try {
        await spotifyService.pause();
        // Verify state after a short delay
        setTimeout(() => fetchPlayerState(), 800);
      } catch (err: any) {
        console.error('Error pausing:', err);
        // Revert on error - clear lock first
        optimisticLockRef.current = { lockedUntil: 0, isPlaying: null };
        fetchPlayerState();
        onError?.(err.message || 'Failed to pause');
      }
    }, [fetchPlayerState, onError, resumePolling, playerState]);

    const resume = useCallback(async () => {
      resumePolling();
      // Optimistic update - show playing immediately
      if (playerState) {
        setPlayerState({ ...playerState, is_playing: true });
        // Lock for 1.5 seconds to prevent flicker from stale API responses
        optimisticLockRef.current = { 
          lockedUntil: Date.now() + 1500, 
          isPlaying: true 
        };
      }
      try {
        await spotifyService.resume();
        setTimeout(() => fetchPlayerState(), 800);
      } catch (err: any) {
        console.error('Error resuming:', err);
        // Revert on error - clear lock first
        optimisticLockRef.current = { lockedUntil: 0, isPlaying: null };
        fetchPlayerState();
        onError?.(err.message || 'Failed to resume');
      }
    }, [fetchPlayerState, onError, resumePolling, playerState]);

    const next = useCallback(async () => {
      resumePolling();
      setIsLoading(true); // Show loading for track change
      try {
        await spotifyService.skipToNext();
        // Fetch new track info after a short delay
        setTimeout(async () => {
          await fetchPlayerState();
          setIsLoading(false);
        }, 500);
      } catch (err: any) {
        console.error('Error skipping to next:', err);
        setIsLoading(false);
        onError?.(err.message || 'Failed to skip');
      }
    }, [fetchPlayerState, onError, resumePolling]);

    const previous = useCallback(async () => {
      resumePolling();
      setIsLoading(true);
      try {
        await spotifyService.skipToPrevious();
        setTimeout(async () => {
          await fetchPlayerState();
          setIsLoading(false);
        }, 500);
      } catch (err: any) {
        console.error('Error skipping to previous:', err);
        setIsLoading(false);
        onError?.(err.message || 'Failed to skip');
      }
    }, [fetchPlayerState, onError, resumePolling]);

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
      play,
      pause,
      resume,
      next,
      previous,
      getState: () => playerState,
      refreshState: () => {
        resumePolling();
        return fetchPlayerState();
      },
      show: () => {
        setIsDismissed(false);
        dismissedTrackUriRef.current = null;
      },
    }));

    // Format time for display
    const formatTime = (ms: number) => {
      const seconds = Math.floor(ms / 1000);
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    // Drag to dismiss functionality
    const translateY = useRef(new Animated.Value(0)).current;
    const currentPositionRef = useRef(0); // Track the current resting Y position
    const DISMISS_THRESHOLD = 120;
    const MIN_Y = -screenHeight + 200; // How high it can go (near top)
    const MAX_Y = 0; // How low it can go (bottom position)
    
    // Store callbacks in refs to avoid stale closures in panResponder
    const pauseRef = useRef(pause);
    const onDismissRef = useRef(onDismiss);
    
    // Keep refs updated
    useEffect(() => {
      pauseRef.current = pause;
      onDismissRef.current = onDismiss;
    }, [pause, onDismiss]);
    
    const panResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          // Respond to vertical drags (up or down)
          return Math.abs(gestureState.dy) > 10 && Math.abs(gestureState.dx) < 30;
        },
        onPanResponderGrant: () => {
          // Stop any ongoing animation and store current position
          translateY.stopAnimation((value) => {
            currentPositionRef.current = value;
            translateY.setOffset(value);
            translateY.setValue(0);
          });
        },
        onPanResponderMove: (_, gestureState) => {
          // Allow movement in both directions, clamped to bounds
          const newY = currentPositionRef.current + gestureState.dy;
          const clampedY = Math.min(MAX_Y, Math.max(MIN_Y, newY));
          translateY.setValue(clampedY - currentPositionRef.current);
        },
        onPanResponderRelease: (_, gestureState) => {
          translateY.flattenOffset();
          const finalY = currentPositionRef.current + gestureState.dy;
          
          // Check for dismiss gesture (fast swipe down past threshold)
          if (gestureState.dy > DISMISS_THRESHOLD && gestureState.vy > 0.3) {
            // Pause and dismiss
            pauseRef.current().catch(() => {});
            Animated.timing(translateY, {
              toValue: 300,
              duration: 200,
              useNativeDriver: true,
            }).start(() => {
              // Track which song was dismissed so we don't auto-show it again
              dismissedTrackUriRef.current = lastTrackUriRef.current;
              setIsDismissed(true);
              onDismissRef.current?.();
              translateY.setValue(0);
              currentPositionRef.current = 0;
            });
          } else {
            // Snap to a valid position
            const clampedY = Math.min(MAX_Y, Math.max(MIN_Y, finalY));
            currentPositionRef.current = clampedY;
            Animated.spring(translateY, {
              toValue: clampedY,
              useNativeDriver: true,
              tension: 100,
              friction: 10,
            }).start();
          }
        },
      })
    ).current;

    // Don't render if showPlayer is false or dismissed
    if (!showPlayer || isDismissed) return null;

    // Show player if we have track info (even when paused) OR if loading
    // The track_uri remains even when paused, so player stays visible
    const hasTrackInfo = playerState?.track_uri || playerState?.track_name;
    if (!hasTrackInfo && !isLoading) return null;

    // Calculate progress percentage
    const progressPercent = playerState?.duration_ms 
      ? (displayProgress / playerState.duration_ms) * 100 
      : 0;

    return (
      <Animated.View 
        style={[
          isExpanded ? styles.containerExpanded : styles.container, 
          style, 
          { transform: [{ translateY }] }
        ]}
        {...panResponder.panHandlers}
      >
        {/* Drag handle indicator */}
        <View style={styles.dragHandle}>
          <View style={styles.dragIndicator} />
        </View>
        
        {isLoading && !playerState?.track_uri && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color={colors.spotify} />
            <Text style={styles.loadingText}>Connecting...</Text>
          </View>
        )}
        
        {playerState?.track_uri && (
          <>
            {/* Mini Pill (default collapsed view) */}
            {!isExpanded ? (
              <TouchableOpacity 
                style={styles.player}
                onPress={() => setIsExpanded(true)}
                activeOpacity={0.9}
              >
                {/* Album Art - Small */}
                {playerState.album_art_url && (
                  <Image
                    source={{ uri: playerState.album_art_url }}
                    style={styles.albumArt}
                  />
                )}
                
                {/* Track Info - Minimal */}
                <View style={styles.trackInfo}>
                  <Text style={styles.trackName} numberOfLines={1}>
                    {playerState.track_name || 'Unknown Track'}
                  </Text>
                  <Text style={styles.artistName} numberOfLines={1}>
                    {playerState.artist_name || 'Unknown Artist'}
                  </Text>
                </View>
                
                {/* Play/Pause button */}
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    playerState.is_playing ? pause() : resume();
                  }}
                  style={styles.playPauseButton}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color={colors.background} />
                  ) : (
                    <Ionicons
                      name={playerState.is_playing ? 'pause' : 'play'}
                      size={18}
                      color={colors.background}
                    />
                  )}
                </TouchableOpacity>
                
                {/* Dismiss X */}
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    pauseRef.current().catch(() => {});
                    // Track which song was dismissed so we don't auto-show it again
                    dismissedTrackUriRef.current = lastTrackUriRef.current;
                    setIsDismissed(true);
                    onDismissRef.current?.();
                  }}
                  style={styles.dismissButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={16} color={colors.textMuted} />
                </TouchableOpacity>
                
                {/* Progress bar at bottom */}
                <View style={styles.progressContainer}>
                  <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
                </View>
              </TouchableOpacity>
            ) : (
              /* Expanded view with more controls */
              <View style={styles.playerExpanded}>
                {/* Collapse button */}
                <TouchableOpacity 
                  style={styles.collapseButton}
                  onPress={() => setIsExpanded(false)}
                >
                  <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
                </TouchableOpacity>
                
                {/* Album Art - Larger */}
                {playerState.album_art_url && (
                  <Image
                    source={{ uri: playerState.album_art_url }}
                    style={styles.albumArtExpanded}
                  />
                )}
                
                {/* Track Info */}
                <View style={styles.trackInfoExpanded}>
                  <Text style={styles.trackNameExpanded} numberOfLines={2}>
                    {playerState.track_name || 'Unknown Track'}
                  </Text>
                  <Text style={styles.artistNameExpanded} numberOfLines={1}>
                    {playerState.artist_name || 'Unknown Artist'}
                  </Text>
                </View>
                
                {/* Progress with time labels */}
                <View style={styles.progressContainerExpanded}>
                  <Text style={styles.progressTime}>{formatTime(displayProgress)}</Text>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressBarExpanded, { width: `${progressPercent}%` }]} />
                  </View>
                  <Text style={styles.progressTime}>{formatTime(playerState.duration_ms || 0)}</Text>
                </View>
                
                {/* Full Controls */}
                <View style={styles.controlsExpanded}>
                  <TouchableOpacity
                    onPress={playerState.is_playing ? pause : resume}
                    style={styles.playPauseButtonExpanded}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color={colors.background} />
                    ) : (
                      <Ionicons
                        name={playerState.is_playing ? 'pause' : 'play'}
                        size={28}
                        color={colors.background}
                      />
                    )}
                  </TouchableOpacity>
                </View>
                
                {/* Dismiss button */}
                <TouchableOpacity
                  onPress={() => {
                    pauseRef.current().catch(() => {});
                    // Track which song was dismissed so we don't auto-show it again
                    dismissedTrackUriRef.current = lastTrackUriRef.current;
                    setIsDismissed(true);
                    onDismissRef.current?.();
                  }}
                  style={styles.dismissButtonExpanded}
                >
                  <Ionicons name="close-circle" size={24} color={colors.textMuted} />
                  <Text style={styles.dismissText}>Close Player</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </Animated.View>
    );
  }
);

// ============================================================================
// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  // Mini pill container (collapsed)
  container: {
    position: 'absolute',
    bottom: 20,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(30, 30, 35, 0.98)',
    borderRadius: 20,
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  // Expanded container
  containerExpanded: {
    position: 'absolute',
    bottom: 20,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(25, 25, 30, 0.98)',
    borderRadius: 24,
    paddingTop: 8,
    paddingBottom: 16,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  dragHandle: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  dragIndicator: {
    width: 36,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: 2,
  },
  loadingOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 12,
    marginLeft: 8,
  },
  // Mini pill player layout
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  albumArt: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  trackInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  trackName: {
    color: colors.textLight,
    fontSize: 13,
    fontWeight: '600',
  },
  artistName: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  progressContainer: {
    position: 'absolute',
    bottom: -6,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 1,
  },
  progressBar: {
    height: '100%',
    backgroundColor: colors.spotify,
    borderRadius: 1,
  },
  playPauseButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.spotify,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  // Expanded player styles
  playerExpanded: {
    alignItems: 'center',
  },
  collapseButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    padding: 4,
  },
  albumArtExpanded: {
    width: 120,
    height: 120,
    borderRadius: 12,
    backgroundColor: colors.background,
    marginBottom: 12,
  },
  trackInfoExpanded: {
    alignItems: 'center',
    marginBottom: 12,
    width: '100%',
  },
  trackNameExpanded: {
    color: colors.textLight,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  artistNameExpanded: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  progressContainerExpanded: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 2,
    marginHorizontal: 8,
  },
  progressBarExpanded: {
    height: '100%',
    backgroundColor: colors.spotify,
    borderRadius: 2,
  },
  progressTime: {
    color: colors.textMuted,
    fontSize: 10,
    width: 36,
    textAlign: 'center',
  },
  controlsExpanded: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  controlButtonExpanded: {
    padding: 12,
  },
  playPauseButtonExpanded: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.spotify,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
  },
  dismissButtonExpanded: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  dismissText: {
    color: colors.textMuted,
    fontSize: 12,
    marginLeft: 6,
  },
  // Legacy styles (unused)
  progressText: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 4,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  controlButton: {
    padding: 8,
  },
  branding: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  brandingText: {
    color: colors.spotify,
    fontSize: 10,
    marginLeft: 4,
  },
});

export default SpotifyRemotePlayer;
