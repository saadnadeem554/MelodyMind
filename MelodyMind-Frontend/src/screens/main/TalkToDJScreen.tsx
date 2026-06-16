import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
  Platform,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { Colors } from '../../constants/colors';
import { useAudioRecording } from '../../hooks/useAudioRecording';
import { voiceService } from '../../services/voiceService';
import { spotifyService, SpotifyPlayerState } from '../../services/spotifyService';
import SpotifyRemotePlayer, { SpotifyRemotePlayerRef } from '../../components/SpotifyRemotePlayer';
import AgentThinkingDropdown, { ThinkingStep } from '../../components/AgentThinkingDropdown';
import { showAlert } from '../../components/CustomAlert';
import { 
  VoiceSessionResponse, 
  VoiceMessageResponse, 
  VoicePlaylist,
  VoicePersona,
  VoiceCapabilities,
} from '../../types/api';

const SCREEN_WIDTH = Dimensions.get('window').width;
const BLOB_SIZE = SCREEN_WIDTH * 0.6;
const WAVEFORM_BAR_COUNT = 7;

const LAYER_CONFIGS = [
  {
    size: 1.4,
    color: 'rgba(92, 0, 255, 0.32)',
    rotateDir: 1,
    scaleVariance: 0.08,
    wobbleRadius: 8,
    durationOffset: 0,
  },
  {
    size: 1.05,
    color: 'rgba(0, 214, 255, 0.38)',
    rotateDir: -0.8,
    scaleVariance: 0.12,
    wobbleRadius: 12,
    durationOffset: 300,
  },
  {
    size: 0.82,
    color: 'rgba(255, 255, 255, 0.04)',
    rotateDir: 0.6,
    scaleVariance: 0.06,
    wobbleRadius: 6,
    durationOffset: 450,
  },
  {
    size: 1.2,
    color: 'rgba(0, 141, 255, 0.22)',
    rotateDir: 1.3,
    scaleVariance: 0.1,
    wobbleRadius: 10,
    durationOffset: 200,
  },
];

const MOTION_PRESETS = {
  idle: {
    scaleDuration: 3200,
    wobbleDuration: 4600,
    rotateDuration: 15000,
    scaleIntensity: 0.7,
    wobbleIntensity: 0.6,
  },
  listening: {
    scaleDuration: 1600,
    wobbleDuration: 2600,
    rotateDuration: 9000,
    scaleIntensity: 1.25,
    wobbleIntensity: 1,
  },
} as const;

type MotionMode = keyof typeof MOTION_PRESETS;

const easeSoft = Easing.bezier(0.42, 0, 0.58, 1);
const easeDrift = Easing.bezier(0.33, 0.0, 0.67, 1);

// More granular states for better UI feedback
type ListeningState = 
  | 'idle' 
  | 'listening' 
  | 'transcribing' 
  | 'thinking'      // AI is generating response
  | 'searching'     // Searching for music
  | 'responding'    // Playing voice response
  | 'playing';      // Playing music track

// Recommended smooth voice personas for DJ experience
const RECOMMENDED_PERSONAS: Array<{ id: VoicePersona; name: string; description: string }> = [
  { id: 'soothing', name: 'Velvet Midnight', description: 'Smooth, calming DJ voice perfect for relaxed sessions' },
  { id: 'friendly', name: 'Luminous Cruise', description: 'Warm and approachable, makes every interaction feel personal' },
  { id: 'default', name: 'Neon Whisper', description: 'Balanced and professional, ideal for all music moods' },
  { id: 'energetic', name: 'Electric Pulse', description: 'Vibrant and dynamic, brings energy to your experience' },
];

interface TalkToDJScreenProps {
  navigation: any;
}

export default function TalkToDJScreen({ navigation }: TalkToDJScreenProps) {
  // Voice session state
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionActive, setSessionActive] = useState(false);
  // Default persona (hardcoded to first recommended persona)
  const defaultPersona: VoicePersona = RECOMMENDED_PERSONAS[0].id;
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);
  
  // Use a ref to track the current session ID for async operations
  // This avoids stale closure issues with useState
  const sessionIdRef = useRef<string | null>(null);
  
  // UI state
  const [state, setState] = useState<ListeningState>('idle');
  const [statusMessage, setStatusMessage] = useState('Tap mic to talk to your DJ');
  const [currentResponse, setCurrentResponse] = useState<string>('');
  const [transcript, setTranscript] = useState<string>('');
  
  // Current track (no queue - instant playback)
  const [currentTrack, setCurrentTrack] = useState<VoicePlaylist | null>(null);
  const nowPlaying = currentTrack?.songs?.[0];
  
  // Song cache for DJ - stores pre-fetched songs for faster playback
  // When DJ returns multiple songs, we play the first and cache the rest
  const cachedSongsRef = useRef<Array<{
    title: string;
    artist: string;
    spotify_uri: string;
    album_art?: string;
    mood?: string;
    genre?: string;
  }>>([]);
  
  // Audio playback
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  
  // Track playback state (remote/open-in-Spotify fallback)
  const [isPlayingTrack, setIsPlayingTrack] = useState(false);
  
  // Liked songs state
  const [isLiked, setIsLiked] = useState(false);
  const [isSavingToLiked, setIsSavingToLiked] = useState(false);
  
  // Spotify Remote Player state (controls Spotify app remotely)
  const spotifyPlayerRef = useRef<SpotifyRemotePlayerRef>(null);
  const [spotifyPlayerReady, setSpotifyPlayerReady] = useState(false);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  
  // Loading states
  const [isInitializing, setIsInitializing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Thinking dropdown state
  const [thinkingSteps, setThinkingSteps] = useState<ThinkingStep[]>([]);
  const [isDJThinking, setIsDJThinking] = useState(false);
  const thinkingStepIdRef = useRef(0);

  // Helper to add a thinking step
  const addThinkingStep = useCallback((text: string) => {
    const step: ThinkingStep = {
      id: `dj-step-${++thinkingStepIdRef.current}`,
      text,
      timestamp: Date.now(),
    };
    setThinkingSteps((prev) => [...prev, step]);
  }, []);

  // Start thinking mode
  const startDJThinking = useCallback(() => {
    setThinkingSteps([]);
    setIsDJThinking(true);
    thinkingStepIdRef.current = 0;
  }, []);

  // Stop thinking mode
  const stopDJThinking = useCallback(() => {
    setIsDJThinking(false);
  }, []);

  // Audio recording hook
  const {
    recordingState,
    startRecording,
    stopRecording,
    cancelRecording,
    requestPermissions,
  } = useAudioRecording();

  // Layered blob animation values
  const layerAnims = useRef(
      LAYER_CONFIGS.map(() => ({
        phase: new Animated.Value(0),
        rotate: new Animated.Value(0),
        translateX: new Animated.Value(0),
        translateY: new Animated.Value(0),
      }))
  ).current;

  const layerLoops = useRef(
    LAYER_CONFIGS.map(() => ({
        phase: null as Animated.CompositeAnimation | null,
      rotate: null as Animated.CompositeAnimation | null,
      translate: null as Animated.CompositeAnimation | null,
    }))
  ).current;

  const glowPulse = useRef(new Animated.Value(0.35)).current;
  const glowLoop = useRef<Animated.CompositeAnimation | null>(null);
  const waveformBarAnims = useRef(
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => new Animated.Value(0.25))
  ).current;
  const waveformBarLoops = useRef(
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => null as Animated.CompositeAnimation | null)
  ).current;
  const recordingDotPulse = useRef(new Animated.Value(0.55)).current;
  const recordingDotLoop = useRef<Animated.CompositeAnimation | null>(null);

  const stopFluidMotion = useCallback(() => {
    layerLoops.forEach((loopSet, index) => {
      loopSet.phase?.stop();
      loopSet.rotate?.stop();
      loopSet.translate?.stop();
      try {
        layerAnims[index].phase.stopAnimation();
      } catch (e) {}
      layerAnims[index].phase.setValue(0);
      layerAnims[index].translateX.stopAnimation();
      layerAnims[index].translateY.stopAnimation();
      layerAnims[index].rotate.stopAnimation();
      loopSet.phase = null;
      loopSet.rotate = null;
      loopSet.translate = null;
    });

    if (glowLoop.current) {
      glowLoop.current.stop();
      glowLoop.current = null;
    }
  }, [layerAnims, layerLoops]);

  const startGlowPulse = useCallback(
    (mode: MotionMode) => {
      glowLoop.current?.stop();

      const range = mode === 'listening' ? [0.5, 0.95] : [0.25, 0.6];
      const upDuration = mode === 'listening' ? 1400 : 2400;
      const downDuration = mode === 'listening' ? 1600 : 2800;
      glowPulse.setValue(range[0]);

      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulse, {
            toValue: range[1],
            duration: upDuration,
            easing: easeSoft,
            useNativeDriver: true,
          }),
          Animated.timing(glowPulse, {
            toValue: range[0],
            duration: downDuration,
            easing: easeSoft,
            useNativeDriver: true,
          }),
        ])
      );

      glowLoop.current = loop;
      loop.start();
    },
    [glowPulse]
  );

  const startFluidMotion = useCallback(
    (mode: MotionMode) => {
      stopFluidMotion();
      const preset = MOTION_PRESETS[mode];
      startGlowPulse(mode);

      LAYER_CONFIGS.forEach((layer, index) => {
        const anim = layerAnims[index];
          anim.phase.setValue(0);
        anim.translateX.setValue(0);
        anim.translateY.setValue(0);
        anim.rotate.setValue(0);

        const scaleDelta = layer.scaleVariance * preset.scaleIntensity;
        const scaleDuration = preset.scaleDuration + layer.durationOffset;
        const phaseLoop = Animated.loop(
          Animated.timing(anim.phase, {
            toValue: 1,
            duration: scaleDuration * 2, // full cycle
            easing: easeSoft,
            useNativeDriver: true,
          })
        );
        phaseLoop.start();
        layerLoops[index].phase = phaseLoop;

        const rotateDuration = preset.rotateDuration / Math.max(0.3, Math.abs(layer.rotateDir));
        const rotateLoop = Animated.loop(
          Animated.timing(anim.rotate, {
            toValue: 1,
            duration: rotateDuration,
            easing: Easing.linear,
            useNativeDriver: true,
          })
        );
        rotateLoop.start();
        layerLoops[index].rotate = rotateLoop;

        const wobbleRadius = layer.wobbleRadius * preset.wobbleIntensity;
        const translateDuration = preset.wobbleDuration + layer.durationOffset;
        const wobbleKeyframes = [
          { x: wobbleRadius, y: -wobbleRadius * 0.5 },
          { x: -wobbleRadius * 0.2, y: wobbleRadius },
          { x: -wobbleRadius, y: -wobbleRadius * 0.8 },
          { x: wobbleRadius * 0.3, y: 0 },
        ];

        const translateLoop = Animated.loop(
          Animated.sequence(
            wobbleKeyframes.map((point) =>
              Animated.parallel([
                Animated.timing(anim.translateX, {
                  toValue: point.x,
                  duration: translateDuration,
                  easing: easeDrift,
                  useNativeDriver: true,
                }),
                Animated.timing(anim.translateY, {
                  toValue: point.y,
                  duration: translateDuration,
                  easing: easeDrift,
                  useNativeDriver: true,
                }),
              ])
            )
          )
        );
        translateLoop.start();
        layerLoops[index].translate = translateLoop;
      });
    },
    [layerAnims, layerLoops, startGlowPulse, stopFluidMotion]
  );

  const stopRecordingFeedbackMotion = useCallback(() => {
    waveformBarLoops.forEach((loop, index) => {
      loop?.stop();
      waveformBarLoops[index] = null;
      waveformBarAnims[index].stopAnimation();
      waveformBarAnims[index].setValue(0.25);
    });

    recordingDotLoop.current?.stop();
    recordingDotLoop.current = null;
    recordingDotPulse.stopAnimation();
    recordingDotPulse.setValue(0.55);
  }, [recordingDotPulse, waveformBarAnims, waveformBarLoops]);

  const startRecordingFeedbackMotion = useCallback(() => {
    stopRecordingFeedbackMotion();

    waveformBarAnims.forEach((barAnim, index) => {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.delay(index * 70),
          Animated.timing(barAnim, {
            toValue: 0.95,
            duration: 260 + index * 35,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(barAnim, {
            toValue: 0.3,
            duration: 300 + index * 45,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(barAnim, {
            toValue: 0.65,
            duration: 220 + index * 20,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );

      waveformBarLoops[index] = loop;
      loop.start();
    });

    recordingDotPulse.setValue(0.55);
    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(recordingDotPulse, {
          toValue: 1,
          duration: 520,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(recordingDotPulse, {
          toValue: 0.45,
          duration: 520,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    recordingDotLoop.current = dotLoop;
    dotLoop.start();
  }, [recordingDotPulse, stopRecordingFeedbackMotion, waveformBarAnims, waveformBarLoops]);

  useEffect(() => {
    startFluidMotion(recordingState.isRecording ? 'listening' : 'idle');
    return () => {
      stopFluidMotion();
    };
  }, [recordingState.isRecording, startFluidMotion, stopFluidMotion]);

  useEffect(() => {
    if (recordingState.isRecording) {
      startRecordingFeedbackMotion();
    } else {
      stopRecordingFeedbackMotion();
    }

    return () => {
      stopRecordingFeedbackMotion();
    };
  }, [recordingState.isRecording, startRecordingFeedbackMotion, stopRecordingFeedbackMotion]);

  // Load capabilities and request permissions on mount
  useEffect(() => {
    const initialize = async () => {
      try {
        const caps = await voiceService.getCapabilities();
        setCapabilities(caps);
        
        if (!caps.stt_available || !caps.tts_available) {
          showAlert(
            'Service Unavailable',
            'Voice services are currently unavailable. Please try again later.',
            [{ text: 'OK', onPress: () => navigation.goBack() }]
          );
          return;
        }
        
        // Request permissions upfront
        await requestPermissions();
      } catch (error: any) {
        console.error('Failed to load capabilities:', error);
        
        // If auth error (401), let AuthContext handle logout - don't show alert
        if (error?.status === 401) {
          console.log('Auth error during initialization - user being logged out');
          return;
        }
        
        showAlert(
          'Initialization Failed',
          'Could not initialize Talk to DJ. Please check your connection.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }
    };
    
    initialize();
  }, [navigation, requestPermissions]);

  // Clean up sound instances when they change or on unmount
  useEffect(() => {
    return () => {
      if (sound) {
        sound.unloadAsync().catch(() => {});
      }
    };
  }, [sound]);

  // Check Spotify connection on mount
  useEffect(() => {
    checkSpotifyConnection();
  }, [checkSpotifyConnection]);

  // End the active session when component unmounts
  useEffect(() => {
    return () => {
      const activeSessionId = sessionIdRef.current;
      if (activeSessionId) {
        voiceService.endSession(activeSessionId).catch(() => {});
        sessionIdRef.current = null;
      }
    };
  }, []);

  /**
   * Initialize a new voice session
   */
  const initializeSession = async (
    options?: { silent?: boolean }
  ): Promise<string | null> => {
    // Check using ref for most up-to-date value
    if (sessionIdRef.current) {
      return sessionIdRef.current;
    }
    
    if (!options?.silent) {
      setIsInitializing(true);
    }
    try {
      const response: VoiceSessionResponse = await voiceService.startSession(defaultPersona);
      
      // Update both ref (for immediate use) and state (for UI)
      sessionIdRef.current = response.session_id;
      setSessionId(response.session_id);
      setSessionActive(true);
      
      // Play greeting audio unless we're silently restarting
      if (!options?.silent) {
        setStatusMessage(response.greeting_text);
        if (response.greeting_audio && (response.audio_format === 'mp3' || response.audio_format === 'wav')) {
          await playAudioResponse(response.greeting_audio, response.audio_format);
        }
        setStatusMessage('Tap mic to talk');
      }
      
      console.log('Voice session started:', response.session_id);
      return response.session_id;
    } catch (error: any) {
      console.error('Failed to start session:', error);
      
      // If auth error, let AuthContext handle logout - don't show alert
      if (error?.status === 401) {
        console.log('Auth error during session init - user being logged out');
        return null;
      }
      
      if (!options?.silent) {
        showAlert('Error', 'Failed to start DJ session. Please try again.');
      }
      return null;
    } finally {
      if (!options?.silent) {
        setIsInitializing(false);
      }
    }
  };

  const normalizeSpotifyUri = (spotifyUri?: string) => {
    if (!spotifyUri) return undefined;
    if (spotifyUri.startsWith('spotify:track:')) return spotifyUri;
    if (spotifyUri.startsWith('spotify:')) return spotifyUri;
    // If we just have an ID, prefix it
    return `spotify:track:${spotifyUri}`;
  };

  // Check if Spotify is connected
  const checkSpotifyConnection = useCallback(async () => {
    try {
      const status = await spotifyService.getStatus();
      setSpotifyConnected(status.connected);
      if (status.connected) {
        setSpotifyPlayerReady(true);
        console.log('Spotify connected, remote player ready');
      }
      return status.connected;
    } catch (error: any) {
      console.log('Could not check Spotify connection:', error);
      return false;
    }
  }, []);

  // Handle Spotify player state changes
  const handleSpotifyStateChange = useCallback((state: SpotifyPlayerState) => {
    console.log('Spotify state changed:', state.is_playing ? 'playing' : 'paused', state.track_name);
    setIsPlayingTrack(state.is_playing);
  }, []);

  // Handle when a track starts playing in Spotify
  const handleSpotifyTrackStart = useCallback((state: SpotifyPlayerState) => {
    console.log('Track started playing:', state.track_name);
    setStatusMessage(`Now Playing: ${state.track_name}`);
    setState('playing');
    setIsPlayingTrack(true);
  }, []);

  // Handle when a track ends in Spotify - prompt to continue conversation
  const handleSpotifyTrackEnd = useCallback(() => {
    console.log('Track ended in Spotify, prompting user to continue');
    setState('idle');
    setStatusMessage('Song finished - tap mic to keep chatting');
    setIsPlayingTrack(false);
    setCurrentTrack(null);
    
    // Clear the response so we're ready for next interaction
    setCurrentResponse('');
  }, []);

  // Handle Spotify player errors
  const handleSpotifyPlayerError = useCallback((error: string) => {
    console.error('Spotify Remote Player error:', error);
    
    // Don't disable player for temporary errors
    if (error.includes('auth') || error.includes('connect')) {
      setSpotifyConnected(false);
      setSpotifyPlayerReady(false);
      setStatusMessage('Spotify disconnected. Please reconnect.');
    } else {
      // Generic error - log it
      console.log('Spotify playback issue:', error);
    }
  }, []);

  /**
   * Check if a request is asking for "next song" or similar
   */
  const isNextSongRequest = (transcript: string): boolean => {
    const lowerTranscript = transcript.toLowerCase();
    const nextPatterns = [
      /\bnext\b/,
      /\bskip\b/,
      /\banother\b.*\bsong\b/,
      /\bsomething\s+(else|similar)\b/,
      /\bplay\s+more\b/,
      /\bmore\s+like\s+this\b/,
      /\bkeep\s+going\b/,
      /\bcontinue\b/,
    ];
    return nextPatterns.some(pattern => pattern.test(lowerTranscript));
  };

  // Save the current track to liked songs
  const saveToLikedSongs = useCallback(async () => {
    if (!nowPlaying?.spotify_uri || isSavingToLiked || isLiked) return;
    
    setIsSavingToLiked(true);
    try {
      // Extract track ID from URI
      const trackId = nowPlaying.spotify_uri.replace('spotify:track:', '');
      const result = await spotifyService.saveToLikedSongs(trackId);
      
      if (result.success || result.already_saved) {
        setIsLiked(true);
        showAlert(
          result.already_saved ? 'Already Saved' : 'Added to Liked Songs',
          result.already_saved 
            ? `${nowPlaying.title} is already in your Liked Songs`
            : `${nowPlaying.title} has been added to your Liked Songs`
        );
      }
    } catch (error) {
      console.error('Failed to save to liked songs:', error);
      showAlert('Error', 'Failed to save to Liked Songs. Please try again.');
    } finally {
      setIsSavingToLiked(false);
    }
  }, [nowPlaying, isSavingToLiked, isLiked, showAlert]);

  // Reset liked state when track changes
  useEffect(() => {
    setIsLiked(false);
  }, [nowPlaying?.spotify_uri]);

  // Open in Spotify app via deep link - ONLY for the manual button
  const openInSpotifyApp = useCallback(async (spotifyUri: string, trackTitle?: string): Promise<boolean> => {
    try {
      const canOpen = await Linking.canOpenURL(spotifyUri);
      if (canOpen) {
        await Linking.openURL(spotifyUri);
        setStatusMessage(trackTitle ? `Opening: ${trackTitle}` : 'Opening in Spotify...');
        return true;
      }
      // Fallback to web URL
      const trackId = spotifyUri.replace('spotify:track:', '');
      const webUrl = `https://open.spotify.com/track/${trackId}`;
      await Linking.openURL(webUrl);
      return true;
    } catch (error) {
      console.error('Failed to open in Spotify:', error);
      return false;
    }
  }, []);

  // Try to activate a Spotify device if none is active
  const tryActivateDevice = useCallback(async (): Promise<boolean> => {
    try {
      console.log('Checking for available Spotify devices...');
      const devicesResponse = await spotifyService.getDevices();
      const devices = devicesResponse.devices || [];
      
      if (devices.length === 0) {
        console.log('No Spotify devices found');
        return false;
      }

      // Find an active device first, or use the first available
      const activeDevice = devices.find((d: any) => d.is_active);
      if (activeDevice) {
        console.log('Found active device:', activeDevice.name);
        return true; // Already have an active device
      }

      // Transfer playback to the first available device
      const targetDevice = devices[0];
      console.log('Transferring playback to device:', targetDevice.name);
      await spotifyService.transferPlayback(targetDevice.id, false);
      
      // Wait a moment for the transfer to complete
      await new Promise(resolve => setTimeout(resolve, 1000));
      return true;
    } catch (error) {
      console.error('Failed to activate device:', error);
      return false;
    }
  }, []);

  const playTrackInSpotify = useCallback(async (rawSpotifyUri?: string, trackTitle?: string): Promise<boolean> => {
    const spotifyUri = normalizeSpotifyUri(rawSpotifyUri);
    if (!spotifyUri) {
      setStatusMessage('No Spotify URI for this track');
      return false;
    }

    try {
      setIsPlayingTrack(true);
      setState('playing');
      setStatusMessage(trackTitle ? `Starting: ${trackTitle}` : 'Starting playback...');

      // Strategy 1: Try Spotify Remote Player
      if (spotifyPlayerReady && spotifyPlayerRef.current) {
        console.log('Trying Spotify Remote Player...');
        const started = await spotifyPlayerRef.current.play(spotifyUri);
        if (started) {
          return true;
        }
      }

      // Strategy 2: Try direct Web API
      console.log('Trying direct Web API playback...');
      try {
        await spotifyService.playTrack(spotifyUri);
        setCurrentTrack({
          name: trackTitle || 'Unknown Track',
          description: '',
          songs: [{ title: trackTitle || 'Unknown', artist: '', spotify_uri: spotifyUri }],
        });
        return true;
      } catch (apiError: any) {
        console.log('Web API failed, trying to activate a device...');
      }

      // Strategy 3: Try to activate a device and retry
      const deviceActivated = await tryActivateDevice();
      if (deviceActivated) {
        try {
          console.log('Device activated, retrying playback...');
          await spotifyService.playTrack(spotifyUri);
          setCurrentTrack({
            name: trackTitle || 'Unknown Track',
            description: '',
            songs: [{ title: trackTitle || 'Unknown', artist: '', spotify_uri: spotifyUri }],
          });
          return true;
        } catch (retryError) {
          console.error('Playback failed after device activation:', retryError);
        }
      }

      // Strategy 4: Last resort - open in Spotify app (deep link)
      console.log('All API methods failed, opening in Spotify app...');
      setStatusMessage('Opening in Spotify...');
      const opened = await openInSpotifyApp(spotifyUri, trackTitle);
      if (opened) {
        // Give Spotify time to start, then try to get control back
        setTimeout(async () => {
          try {
            await spotifyService.getPlayerState();
            setIsPlayingTrack(true);
          } catch (e) {
            // Ignore - user is in Spotify
          }
        }, 3000);
        return true;
      }

      // Nothing worked - provide helpful guidance
      setState('idle');
      setIsPlayingTrack(false);
      setStatusMessage('Open Spotify app to enable playback');
      
      // Show a helpful alert
      showAlert(
        'Spotify Not Active',
        'Please open the Spotify app and start playing any song, then try again. MelodyMind can control Spotify once it\'s active.',
        [{ text: 'OK' }]
      );
      return false;
      
    } catch (error: any) {
      console.error('Playback failed:', error);
      const errorMessage = error?.detail || error?.message || 'Could not play track';
      
      // Check if it's a device issue
      if (errorMessage.toLowerCase().includes('no active') || errorMessage.toLowerCase().includes('device')) {
        setStatusMessage('Open Spotify to play');
        showAlert(
          'Spotify Not Active',
          'Please open the Spotify app and start playing any song, then try again.',
          [{ text: 'OK' }]
        );
      } else {
        setStatusMessage('Playback error - try again');
      }
      
      setState('idle');
      setIsPlayingTrack(false);
      return false;
    }
  }, [spotifyPlayerReady, tryActivateDevice, openInSpotifyApp]);

  /**
   * Play next song from cache - used for "next song" requests
   * Returns true if a cached song was played, false if cache is empty
   */
  const playNextFromCache = useCallback(async (): Promise<boolean> => {
    if (cachedSongsRef.current.length === 0) {
      console.log('DJ Cache: Empty - will need to fetch new songs');
      return false;
    }

    // Pop the first song from cache
    const nextSong = cachedSongsRef.current.shift()!;
    console.log(`DJ Cache: Playing cached song "${nextSong.title}" by ${nextSong.artist} (${cachedSongsRef.current.length} remaining)`);

    // Update current track display
    setCurrentTrack({
      songs: [nextSong, ...cachedSongsRef.current.slice(0, 4)], // Show next few songs too
    });

    // Play it
    const started = await playTrackInSpotify(nextSong.spotify_uri, nextSong.title);
    return started;
  }, [playTrackInSpotify]);

  const handleTrackAfterVoice = useCallback(async (playlist?: VoicePlaylist) => {
    if (playlist && playlist.songs.length > 0) {
      const firstSong = playlist.songs[0];
      const started = await playTrackInSpotify(firstSong.spotify_uri, firstSong.title);
      if (started) return;
    }

    setState('idle');
    setStatusMessage('Tap mic to talk');
  }, [playTrackInSpotify]);

  /**
   * Fade out DJ voice smoothly over 2 seconds
   */
  const fadeOutDJVoice = async (djSound: Audio.Sound) => {
    try {
      const status = await djSound.getStatusAsync();
      if (!status.isLoaded || !status.isPlaying) return;

      const fadeSteps = 10;
      const fadeDuration = 2000; // 2 seconds
      const stepTime = fadeDuration / fadeSteps;
      
      for (let i = fadeSteps; i >= 0; i--) {
        const volume = i / fadeSteps;
        try {
          const currentStatus = await djSound.getStatusAsync();
          if (!currentStatus.isLoaded) break;
          await djSound.setVolumeAsync(volume);
          await new Promise(resolve => setTimeout(resolve, stepTime));
        } catch {
          break; // Sound might have been unloaded
        }
      }
      
      // Stop and unload after fade
      try {
        await djSound.stopAsync();
        await djSound.unloadAsync();
      } catch {
        // Already unloaded
      }
      setIsPlayingAudio(false);
      console.log('DJ voice faded out');
    } catch (error) {
      console.log('DJ voice fade out error (sound may have ended):', error);
    }
  };

  /**
   * Play audio response from base64
   */
  const playAudioResponse = async (base64Audio: string, format: 'mp3' | 'wav' = 'mp3', playlist?: VoicePlaylist) => {
    console.log('=== playAudioResponse START ===');
    console.log('Audio format:', format);
    console.log('Base64 audio length:', base64Audio?.length || 0);
    console.log('Base64 preview (first 50 chars):', base64Audio?.substring(0, 50));
    
    try {
      // Unload previous sound
      if (sound) {
        console.log('Unloading previous sound...');
        await sound.unloadAsync();
      }

      // Create data URI
      console.log('Decoding base64 audio to URI...');
      const audioUri = voiceService.decodeAudioBase64(base64Audio, format);
      console.log('Audio URI created (length):', audioUri.length);
      console.log('Audio URI preview:', audioUri.substring(0, 100));
      
      // Configure audio mode for playback
      console.log('Setting audio mode for playback...');
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
      });
      console.log('Audio mode set successfully');

      // Load and play
      console.log('Creating Audio.Sound from URI...');
      const { sound: newSound } = await Audio.Sound.createAsync(
        { uri: audioUri },
        { shouldPlay: true }
      );
      console.log('Sound created and should be playing');
      
      // Get initial status
      const status = await newSound.getStatusAsync();
      console.log('Initial playback status:', JSON.stringify({
        isLoaded: status.isLoaded,
        isPlaying: status.isLoaded && status.isPlaying,
        durationMillis: status.isLoaded && status.durationMillis,
        positionMillis: status.isLoaded && status.positionMillis,
      }, null, 2));
      
      setSound(newSound);
      setIsPlayingAudio(true);
      setState('playing');
      console.log('State updated to playing');

      // Start playing the song immediately while DJ is speaking
      // This creates a nice overlap where DJ introduces the song as it starts
      if (playlist && playlist.songs.length > 0) {
        console.log('Starting song playback immediately (DJ voice will fade out)');
        // Small delay to let DJ start speaking first
        setTimeout(async () => {
          await handleTrackAfterVoice(playlist);
          // Fade out DJ voice after song starts
          fadeOutDJVoice(newSound);
        }, 1500); // 1.5 second delay for DJ intro
      }

      // Set up completion callback - just cleanup, no second play
      newSound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded) {
          if (status.didJustFinish) {
            console.log('DJ voice finished playing');
            setIsPlayingAudio(false);
            // Don't call handleTrackAfterVoice here - song already started above
          }
        }
      });
      console.log('=== playAudioResponse END (success) ===');
    } catch (error) {
      console.error('=== playAudioResponse FAILED ===');
      console.error('Error details:', error);
      console.error('Error message:', error instanceof Error ? error.message : 'Unknown error');
      console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      setIsPlayingAudio(false);
      setState('idle');
      setStatusMessage('Tap mic to talk');
    }
  };

  const handleVoiceResponse = async (response: VoiceMessageResponse) => {
    console.log('=== handleVoiceResponse START ===');
    console.log('Response object:', JSON.stringify({
      has_transcript: !!response.transcript,
      transcript_length: response.transcript?.length,
      has_response_text: !!response.response_text,
      response_text_length: response.response_text?.length,
      has_playlist: !!response.playlist,
      playlist_song_count: response.playlist?.songs?.length || 0,
      has_response_audio: !!response.response_audio,
      response_audio_length: response.response_audio?.length || 0,
      audio_format: response.audio_format,
    }, null, 2));

    setTranscript(response.transcript || '');
    setCurrentResponse(response.response_text);
    setState('responding');
    setStatusMessage(response.response_text);

    // Instant track display - replace current track with new one
    if (response.playlist && response.playlist.songs.length > 0) {
      console.log('Setting current track:', response.playlist.songs[0]);
      setCurrentTrack(response.playlist);
      
      // Cache remaining songs for "next song" requests
      if (response.playlist.songs.length > 1) {
        const extraSongs = response.playlist.songs.slice(1);
        // Prepend new songs to cache (most relevant first)
        cachedSongsRef.current = [...extraSongs, ...cachedSongsRef.current].slice(0, 20); // Keep max 20
        console.log(`DJ Cache: Added ${extraSongs.length} songs, cache now has ${cachedSongsRef.current.length} songs`);
      }
    } else {
      console.log('No playlist in response');
    }

    if (response.response_audio) {
      console.log('Response audio present, format:', response.audio_format);
      if (response.audio_format === 'mp3' || response.audio_format === 'wav') {
        console.log('Calling playAudioResponse...');
        // Pass the playlist so we can auto-play track after voice finishes
        await playAudioResponse(response.response_audio, response.audio_format, response.playlist);
      } else {
        console.warn(`Unsupported audio format: ${response.audio_format}`);
      }
    } else {
      console.log('No response audio, triggering track playback directly');
      await handleTrackAfterVoice(response.playlist);
    }
    console.log('=== handleVoiceResponse END ===');
  };

  /**
   * Handle mic press (start recording instantly)
   */
  const handleMicPress = async () => {
    // If already recording, stop and process
    if (recordingState.isRecording) {
      await handleStopRecording();
      return;
    }

    // Initialize session if not active
    if (!sessionActive) {
      const newSessionId = await initializeSession();
      if (!newSessionId) {
        return;
      }
      // Wait a moment for greeting to start, then allow recording
      setTimeout(() => {
        setStatusMessage('Tap mic to talk');
      }, 2000);
      return;
    }

    // Don't start if processing or playing audio
    if (isProcessing || isPlayingAudio) {
      return;
    }

    // Start recording immediately
    setState('listening');
    setStatusMessage('Listening... (tap when done)');
    setTranscript('');
    await startRecording();
  };

  /**
   * Stop recording and process
   */
  const handleStopRecording = async () => {
    console.log('=== handleStopRecording START ===');
    if (!recordingState.isRecording) {
      console.log('Not recording, exiting');
      return;
    }

    // Start thinking dropdown
    startDJThinking();
    
    // Show transcribing state immediately
    setState('transcribing');
    setStatusMessage('Transcribing your voice...');
    addThinkingStep('Processing audio recording...');
    let audioUri: string | null = null;
    
    try {
      // Stop recording and get URI
      console.log('Stopping recording...');
      audioUri = await stopRecording();
      console.log('Recording stopped, URI:', audioUri);
      
      if (!audioUri) {
        throw new Error('No audio recorded');
      }

      addThinkingStep('Transcribing speech to text...');
      
      // Use ref for the most up-to-date session ID (avoids stale closure)
      const currentSessionId = sessionIdRef.current;
      
      console.log('Session info:', {
        currentSessionId,
        sessionIdFromState: sessionId,
        sessionActive,
      });
      
      if (!currentSessionId) {
        throw new Error('No active session');
      }

      console.log('Sending voice message to session:', currentSessionId);
      setIsProcessing(true);
      
      // Update status to show we're thinking
      setStatusMessage('Thinking...');
      setState('thinking');
      addThinkingStep('Sending to DJ for processing...');

      // Upload and process
      console.log('Calling voiceService.sendVoiceMessage...');
      const response: VoiceMessageResponse = await voiceService.sendVoiceMessage(
        currentSessionId,
        audioUri,
        'm4a',
        'mp3'
      );
      console.log('Voice message sent, received response');
      
      // Show transcript immediately when received
      if (response.transcript) {
        setTranscript(response.transcript);
        addThinkingStep(`Heard: "${response.transcript.slice(0, 50)}${response.transcript.length > 50 ? '...' : ''}"`);
        
        // Check if this is a "next song" request and we have cached songs
        if (isNextSongRequest(response.transcript) && cachedSongsRef.current.length > 0) {
          console.log('DJ Cache: "Next song" request detected, using cached song');
          addThinkingStep('Playing next song from queue...');
          
          const cachedPlayed = await playNextFromCache();
          if (cachedPlayed) {
            // Generate a simple "playing next" voice response
            setState('responding');
            const nextSong = currentTrack?.songs?.[0];
            const message = nextSong 
              ? `Now playing ${nextSong.title} by ${nextSong.artist}`
              : 'Playing the next track for you';
            setCurrentResponse(message);
            setStatusMessage(message);
            
            stopDJThinking();
            setIsProcessing(false);
            
            // Skip the full API response since we used cache
            // If there's audio in response we can still play it
            if (response.response_audio && (response.audio_format === 'mp3' || response.audio_format === 'wav')) {
              await playAudioResponse(response.response_audio, response.audio_format);
            } else {
              // Auto-transition to idle after brief display
              setTimeout(() => {
                setState('idle');
                setStatusMessage('Tap mic to talk');
              }, 2000);
            }
            return;
          }
        }
      }
      
      addThinkingStep('Analyzing your mood and request...');
      
      // If response has a playlist, briefly show searching state
      if (response.playlist && response.playlist.songs.length > 0) {
        setState('searching');
        setStatusMessage('Finding the perfect track...');
        addThinkingStep('Searching music database...');
        // Small delay to show the searching state
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const firstSong = response.playlist.songs[0];
        addThinkingStep(`Found: "${firstSong.title}" by ${firstSong.artist}`);
      } else {
        addThinkingStep('Crafting DJ response...');
      }
      
      addThinkingStep('Generating voice response...');
      stopDJThinking();

      await handleVoiceResponse(response);

    } catch (error: any) {
      console.error('=== handleStopRecording ERROR ===');
      console.error('Error object:', error);
      console.error('Error type:', typeof error);
      console.error('Error keys:', Object.keys(error || {}));
      
      let processedError = error;
      let errorMessage =
        processedError?.detail ||
        processedError?.message ||
        'Could not process your message. Please try again.';
      let alertAlreadyShown = false;

      const errorDetail = (processedError?.detail || processedError?.message || '')
        .toString()
        .toLowerCase();
      const sessionExpired =
        processedError?.status === 404 && 
        (errorDetail.includes('session not found') || errorDetail.includes('already ended'));

      console.log('Error analysis:', {
        errorMessage,
        errorDetail,
        sessionExpired,
        hasAudioUri: !!audioUri,
      });

      if (sessionExpired && audioUri) {
        console.warn('Voice session expired. Attempting automatic restart.');
        // Clear both ref and state
        sessionIdRef.current = null;
        setSessionActive(false);
        setSessionId(null);
        setCurrentTrack(null);

        const restartedSessionId = await initializeSession({ silent: true });

        if (!restartedSessionId) {
          console.error('Session restart failed after expiration.');
          setState('idle');
          setStatusMessage('Session expired. Tap mic to start again.');
          showAlert(
            'Session Expired',
            'Your DJ session expired. Please tap the mic again to start a new one.'
          );
          alertAlreadyShown = true;
          return;
        }

        try {
          console.log('Retrying voice message with new session:', restartedSessionId);
          const retryResponse = await voiceService.sendVoiceMessage(
            restartedSessionId,
            audioUri,
            'm4a',
            'mp3'
          );
          await handleVoiceResponse(retryResponse);
          return;
        } catch (retryError: any) {
          processedError = retryError;
          errorMessage =
            retryError?.detail ||
            retryError?.message ||
            'Could not process your message. Please try again.';
        }
      }

      console.error('Failed to process voice message:', processedError);
      setState('idle');
      stopDJThinking();
      if (!alertAlreadyShown) {
        setStatusMessage('Error processing message. Try again.');
        showAlert('Processing Error', errorMessage);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * End the current session and pause any playing music
   */
  const endSession = async () => {
    const currentSessionId = sessionIdRef.current;
    if (!currentSessionId) return;
    
    // Pause any currently playing music
    if (isPlayingTrack && spotifyPlayerRef.current) {
      try {
        await spotifyPlayerRef.current.pause();
        console.log('Paused Spotify playback on session end');
      } catch (error) {
        console.log('Could not pause playback:', error);
      }
    }
    setIsPlayingTrack(false);
    
    // Stop any playing DJ voice audio
    if (sound) {
      try {
        await sound.stopAsync();
        await sound.unloadAsync();
        setSound(null);
      } catch (error) {
        console.log('Could not stop audio:', error);
      }
    }
    setIsPlayingAudio(false);
    
    // Reset both ref and state immediately
    sessionIdRef.current = null;
    setSessionId(null);
    setSessionActive(false);
    setCurrentTrack(null);
    setState('idle');
    setStatusMessage('Session ended. Tap mic to start new session.');
    
    // Try to end on server (ignore errors - session may already be expired)
    try {
      await voiceService.endSession(currentSessionId);
    } catch (error) {
      // Silently ignore - session may already be expired on server
    }
  };

  const haloOpacity = glowPulse.interpolate({
    inputRange: [0.25, 0.95],
    outputRange: [0.25, 0.85],
  });

  const coreScale = glowPulse.interpolate({
    inputRange: [0.25, 0.95],
    outputRange: [0.92, 1.12],
  });

  const logoTintOpacity = glowPulse.interpolate({
    inputRange: [0.25, 0.95],
    outputRange: [0.45, 0.95],
  });

  const accentColor =
    state === 'listening'
      ? Colors.primary
      : state === 'transcribing'
      ? '#9B59B6'  // Purple for transcribing
      : state === 'thinking'
      ? '#FFA500'  // Orange for thinking
      : state === 'searching'
      ? '#3498DB'  // Blue for searching
      : state === 'responding' || state === 'playing'
      ? '#FF6B6B'
      : Colors.secondary;

  const getMicIcon = (): string => {
    if (state === 'transcribing') return 'text-recognition';
    if (state === 'thinking') return 'head-cog-outline';
    if (state === 'searching') return 'magnify';
    if (state === 'responding') return 'account-voice';
    if (state === 'playing') return 'music-note';
    if (recordingState.isRecording) return 'record-rec';
    return 'microphone';
  };

  const getMicLabel = (): string => {
    if (isInitializing) return 'Initializing...';
    if (state === 'transcribing') return 'Transcribing...';
    if (state === 'thinking') return 'Thinking...';
    if (state === 'searching') return 'Finding music...';
    if (state === 'responding') return 'DJ speaking...';
    if (state === 'playing') return 'Now playing...';
    if (recordingState.isRecording) return 'Listening now';
    if (!sessionActive) return 'Tap to start session';
    return 'Tap to talk';
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      
      {/* Spotify Remote Player (controls Spotify app playback) */}
      {spotifyConnected && (
        <SpotifyRemotePlayer
          ref={spotifyPlayerRef}
          pollState={true} // Keep polling to detect external playback
          pollInterval={3000} // 3s for responsive updates
          onStateChange={handleSpotifyStateChange}
          onTrackStart={handleSpotifyTrackStart}
          onTrackEnd={handleSpotifyTrackEnd}
          onError={handleSpotifyPlayerError}
          showPlayer={true} // Let internal logic handle visibility based on track presence
          autoShowOnBackgroundPlayback={true} // Show when Spotify plays externally
          style={styles.spotifyPlayer}
        />
      )}
      
      <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => {
            if (sessionActive) {
              showAlert(
                'End Session?',
                'You have an active session. Do you want to end it?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  { 
                    text: 'End & Go Back', 
                    onPress: async () => {
                      await endSession();
                      navigation.goBack();
                    }
                  }
                ]
              );
            } else {
              navigation.goBack();
            }
          }}
        >
          <MaterialCommunityIcons name="arrow-left" size={28} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>T A L K  T O  Y O U R  D J</Text>
        <TouchableOpacity 
          style={styles.headerButton}
          onPress={() => {
            if (sessionActive) {
              showAlert(
                'Session Active',
                `Current DJ Persona: ${RECOMMENDED_PERSONAS.find(p => p.id === defaultPersona)?.name}\n\nPersona selection has been removed.`,
                [{ text: 'OK' }]
              );
            }
          }}
        >
          <MaterialCommunityIcons name="account-music" size={28} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {/* Main Content */}
      <ScrollView 
        style={styles.scrollContent}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Title Section */}
        <View style={styles.titleSection}>
          <Text style={styles.title}>YOUR AI DJ IS READY</Text>
        </View>

        {/* DJ Thinking Dropdown - shows what the DJ is doing */}
        {(isDJThinking || thinkingSteps.length > 0) && (
          <AgentThinkingDropdown
            steps={thinkingSteps}
            isThinking={isDJThinking}
            fullWidth
          />
        )}

        {/* Animated Blob */}
        <View style={styles.blobContainer}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.halo,
              {
                opacity: haloOpacity,
                borderColor: accentColor,
              },
            ]}
          />

          {LAYER_CONFIGS.map((layer, index) => {
            const anim = layerAnims[index];
            const amplitudeFactor = recordingState.isRecording ? 1.25 : 0.6;
            const rotation = anim.rotate.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', `${360 * layer.rotateDir}deg`],
            });

            return (
              <Animated.View
                key={`layer-${index}`}
                style={[
                  styles.fluidLayer,
                  {
                    width: BLOB_SIZE * layer.size,
                    height: BLOB_SIZE * layer.size,
                    borderRadius: (BLOB_SIZE * layer.size) / 2,
                    backgroundColor: layer.color,
                    transform: [
                      {
                        scale: anim.phase.interpolate({
                          inputRange: [0, 0.25, 0.5, 0.75, 1],
                          outputRange: [
                            1,
                            1 - (layer.scaleVariance / 2) * amplitudeFactor,
                            1 + layer.scaleVariance * amplitudeFactor,
                            1 - (layer.scaleVariance / 2) * amplitudeFactor,
                            1,
                          ],
                        }),
                      },
                      { rotate: rotation },
                      { translateX: anim.translateX },
                      { translateY: anim.translateY },
                    ],
                  },
                ]}
              />
            );
          })}

          <Animated.View
            style={[
              styles.blobCore,
              {
                transform: [{ scale: coreScale }],
                borderColor: accentColor,
                shadowColor: accentColor,
              },
            ]}
          >
            <Animated.Image
              source={require('../../services/talkToDJLogo.png')}
              resizeMode="contain"
              style={[
                styles.blobLogo,
                {
                  tintColor: accentColor,
                  opacity: logoTintOpacity,
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.innerHalo,
                {
                  opacity: haloOpacity,
                  borderColor: accentColor,
                },
              ]}
            />
          </Animated.View>
        </View>

        {/* Status Text */}
        <View style={styles.statusContainer}>
          {/* Processing State Indicator */}
          {(state === 'transcribing' || state === 'thinking' || state === 'searching') && (
            <View style={styles.processingIndicator}>
              <ActivityIndicator size="small" color={accentColor} />
              <Text style={[styles.processingText, { color: accentColor }]}>
                {state === 'transcribing' ? 'Transcribing your voice...' : state === 'searching' ? 'Finding music...' : 'DJ is thinking...'}
              </Text>
            </View>
          )}
          
          <Text style={styles.statusText}>{statusMessage}</Text>
          
          {/* Show current track being played or ready to play */}
          {nowPlaying && (
            <View style={styles.nowPlayingCard}>
              <MaterialCommunityIcons 
                name={state === 'playing' ? 'music-circle' : 'music-note'} 
                size={32} 
                color={state === 'playing' ? Colors.primary : Colors.textSecondary} 
              />
              <View style={styles.nowPlayingInfo}>
                <Text style={styles.nowPlayingLabel}>
                  {state === 'playing' ? 'NOW PLAYING' : 'TRACK READY'}
                </Text>
                <Text style={styles.nowPlayingSong} numberOfLines={1}>
                  {nowPlaying.title || 'Untitled Track'}
                </Text>
                <Text style={styles.nowPlayingArtist} numberOfLines={1}>
                  {nowPlaying.artist || 'Unknown Artist'}
                </Text>
              </View>
              
              {/* Action buttons container */}
              <View style={styles.nowPlayingActions}>
                {/* Add to Liked Songs button */}
                {nowPlaying.spotify_uri && (
                  <TouchableOpacity
                    style={styles.likeButton}
                    onPress={saveToLikedSongs}
                    disabled={isSavingToLiked || isLiked}
                  >
                    {isSavingToLiked ? (
                      <ActivityIndicator size="small" color={Colors.primary} />
                    ) : (
                      <Ionicons 
                        name={isLiked ? 'heart' : 'heart-outline'} 
                        size={24} 
                        color={isLiked ? '#1DB954' : Colors.textSecondary} 
                      />
                    )}
                  </TouchableOpacity>
                )}
                
                {/* Open in Spotify button */}
                {nowPlaying.spotify_uri && (
                  <TouchableOpacity
                    style={styles.playInSpotifyButton}
                    onPress={() => openInSpotifyApp(
                      normalizeSpotifyUri(nowPlaying.spotify_uri) || '',
                      nowPlaying.title
                    )}
                  >
                    <MaterialCommunityIcons name="spotify" size={24} color="#1DB954" />
                    {!spotifyPlayerReady && (
                      <Text style={styles.openInSpotifyText}>Open</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* Show transcript if available */}
          {transcript && (
            <View style={[styles.transcriptCard, state === 'transcribing' && styles.transcriptCardActive]}>
              <MaterialCommunityIcons 
                name={state === 'transcribing' ? 'microphone' : 'account'} 
                size={20} 
                color={state === 'transcribing' ? accentColor : Colors.textSecondary} 
              />
              <Text style={[
                styles.transcriptText,
                state === 'transcribing' && { color: accentColor, fontStyle: 'normal' }
              ]}>
                {transcript}
              </Text>
            </View>
          )}

          {/* Show playlist info if track not playing */}
          {currentTrack && currentTrack.name && !nowPlaying && (
            <View style={styles.playlistCard}>
              <MaterialCommunityIcons name="disc" size={24} color={Colors.primary} />
              <View style={styles.playlistInfo}>
                <Text style={styles.playlistTitle}>{currentTrack.name}</Text>
                {currentTrack.description && (
                  <Text style={styles.playlistDescription}>{currentTrack.description}</Text>
                )}
              </View>
            </View>
          )}
        </View>

        {/* Example Commands (only when idle) */}
        {state === 'idle' && sessionActive && !nowPlaying && (
          <View style={styles.examplesContainer}>
            <Text style={styles.examplesTitle}>Try saying:</Text>
            <View style={styles.examplesRow}>
              <View style={styles.exampleChip}>
                <Text style={styles.exampleText}>"Play upbeat songs"</Text>
              </View>
              <View style={styles.exampleChip}>
                <Text style={styles.exampleText}>"I need calm music"</Text>
              </View>
              <View style={styles.exampleChip}>
                <Text style={styles.exampleText}>"Add some energy"</Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Section with Mic */}
      <View style={styles.bottomSection}>
        {/* Persona selection removed — using default persona */}

        {/* Mic Button */}
        <View style={styles.controlsContainer}>
          {recordingState.isRecording && (
            <View style={styles.recordingCard}>
              <View style={styles.recordingCardHeader}>
                <Animated.View
                  style={[
                    styles.recordingLiveDot,
                    {
                      backgroundColor: accentColor,
                      opacity: recordingDotPulse,
                    },
                  ]}
                />
                <Text style={styles.recordingCardTitle}>Listening...</Text>
                <Text style={styles.recordingTimer}>{recordingState.recordingDuration}s</Text>
              </View>

              <View style={styles.waveformTrack}>
                {waveformBarAnims.map((barAnim, index) => (
                  <Animated.View
                    key={`wave-${index}`}
                    style={[
                      styles.waveformBar,
                      {
                        backgroundColor: accentColor,
                        transform: [{ scaleY: barAnim }],
                      },
                    ]}
                  />
                ))}
              </View>

              <Text style={styles.recordingCardHint}>Tap the mic again to send</Text>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.micButton,
              recordingState.isRecording && styles.micButtonActive,
              (isProcessing || isPlayingAudio || isInitializing) && styles.micButtonDisabled,
            ]}
            onPress={handleMicPress}
            disabled={isProcessing || isInitializing}
            activeOpacity={0.8}
          >
            {isProcessing || isInitializing ? (
              <ActivityIndicator size="large" color={Colors.text} />
            ) : (
              <MaterialCommunityIcons
                name={getMicIcon()}
                size={36}
                color={Colors.text}
              />
            )}
          </TouchableOpacity>
          
          <Text style={styles.micLabel}>
            {getMicLabel()}
          </Text>

          {/* Session controls */}
          {sessionActive && !recordingState.isRecording && !isProcessing && (
            <TouchableOpacity
              style={styles.endSessionButton}
              onPress={endSession}
            >
              <Text style={styles.endSessionText}>End Session</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  spotifyPlayer: {
    // Player is now self-positioning (absolute), just ensure it's above other content
    zIndex: 100,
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
    padding: 8,
  },
  headerTitle: {
    fontSize: 12,
    fontWeight: '300',
    color: Colors.text,
    letterSpacing: 4,
  },
  headerButton: {
    padding: 8,
  },
  scrollContent: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 20,
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 16,
    fontWeight: '300',
    color: Colors.text,
    textAlign: 'center',
    letterSpacing: 4,
  },
  blobContainer: {
    width: BLOB_SIZE,
    height: BLOB_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 30,
  },
  halo: {
    position: 'absolute',
    width: BLOB_SIZE * 1.7,
    height: BLOB_SIZE * 1.7,
    borderRadius: (BLOB_SIZE * 1.7) / 2,
    borderWidth: 0,
    opacity: 0.4,
    shadowColor: '#5e5ce6',
    shadowOpacity: 0.45,
    shadowRadius: 24,
  },
  fluidLayer: {
    position: 'absolute',
    borderRadius: BLOB_SIZE / 2,
    opacity: 0.85,
  },
  blobCore: {
    width: BLOB_SIZE * 0.68,
    height: BLOB_SIZE * 0.68,
    borderRadius: (BLOB_SIZE * 0.68) / 2,
    backgroundColor: 'rgba(6, 7, 12, 0.65)',
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  blobLogo: {
    width: BLOB_SIZE * 0.34,
    height: BLOB_SIZE * 0.34,
  },
  innerHalo: {
    position: 'absolute',
    width: BLOB_SIZE * 0.85,
    height: BLOB_SIZE * 0.85,
    borderRadius: (BLOB_SIZE * 0.85) / 2,
    borderWidth: 0,
  },
  statusContainer: {
    alignItems: 'center',
    minHeight: 80,
    justifyContent: 'center',
    marginTop: 10,
    width: '100%',
  },
  processingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 20,
  },
  processingText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 10,
    letterSpacing: 0.5,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '500',
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 12,
    paddingHorizontal: 20,
  },
  nowPlayingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: Colors.primary,
    width: '100%',
    marginBottom: 12,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  nowPlayingInfo: {
    marginLeft: 16,
    flex: 1,
  },
  nowPlayingLabel: {
    fontSize: 11,
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 2,
    fontWeight: '700',
  },
  nowPlayingSong: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.text,
    marginTop: 6,
  },
  nowPlayingArtist: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 3,
  },
  nowPlayingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  likeButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(29, 185, 84, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 40,
    minHeight: 40,
  },
  playInSpotifyButton: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(29, 185, 84, 0.1)',
  },
  openInSpotifyText: {
    fontSize: 10,
    color: '#1DB954',
    marginTop: 2,
    fontWeight: '600',
  },
  transcriptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
    width: '100%',
  },
  transcriptText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginLeft: 8,
    flex: 1,
    fontStyle: 'italic',
  },
  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    width: '100%',
  },
  playlistInfo: {
    marginLeft: 12,
    flex: 1,
  },
  playlistTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: Colors.text,
  },
  playlistDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  bottomSection: {
    paddingBottom: 20,
    paddingTop: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  personaContainer: {
    width: '100%',
    marginBottom: 20,
  },
  personaTitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 2,
    textAlign: 'center',
  },
  personaList: {
    paddingHorizontal: 4,
  },
  personaChip: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 2,
    borderColor: Colors.border,
    marginHorizontal: 6,
    width: 180,
  },
  personaChipActive: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}15`,
  },
  personaName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: Colors.text,
    marginBottom: 4,
  },
  personaNameActive: {
    color: Colors.primary,
  },
  personaDescription: {
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 14,
  },
  examplesContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  examplesTitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  examplesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  exampleChip: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  exampleText: {
    fontSize: 12,
    color: Colors.text,
  },
  controlsContainer: {
    alignItems: 'center',
    paddingVertical: 10,
    width: '100%',
  },
  recordingCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
  },
  recordingCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recordingLiveDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    marginRight: 8,
  },
  recordingCardTitle: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  recordingTimer: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  waveformTrack: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  waveformBar: {
    width: 7,
    height: 24,
    borderRadius: 4,
    opacity: 0.95,
  },
  recordingCardHint: {
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  micButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  micButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  micButtonDisabled: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    opacity: 0.6,
  },
  micLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 12,
    textAlign: 'center',
  },
  endSessionButton: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.error,
  },
  endSessionText: {
    fontSize: 12,
    color: Colors.text,
    fontWeight: '600',
  },
});
