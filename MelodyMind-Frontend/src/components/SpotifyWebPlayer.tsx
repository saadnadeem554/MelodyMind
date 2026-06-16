/**
 * SpotifyWebPlayer - In-app Spotify playback using Web Playback SDK
 * 
 * This component embeds Spotify's Web Playback SDK in a WebView to enable
 * in-app audio playback for Spotify Premium users without leaving the app.
 * 
 * The Web Playback SDK creates a virtual Spotify Connect device in the WebView
 * that can play full tracks for premium users.
 */
import React, { useRef, useImperativeHandle, forwardRef, useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

// Types for the player
export interface SpotifyPlayerState {
  isReady: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  currentTrack: {
    id: string;
    name: string;
    artist: string;
    album: string;
    duration_ms: number;
    uri: string;
  } | null;
  position_ms: number;
  duration_ms: number;
  volume: number;
  deviceId: string | null;
}

export interface SpotifyWebPlayerRef {
  play: (trackUri: string) => void;
  pause: () => void;
  resume: () => void;
  seek: (position_ms: number) => void;
  setVolume: (volume: number) => void;
  getState: () => SpotifyPlayerState;
  getDeviceId: () => string | null;
}

export interface SpotifyWebPlayerProps {
  accessToken: string;
  playerName?: string;
  volume?: number;
  onReady?: (deviceId: string) => void;
  onNotReady?: () => void;
  onPlayerStateChange?: (state: SpotifyPlayerState) => void;
  onTrackEnd?: () => void;
  onError?: (error: string) => void;
  showPlayer?: boolean; // Whether to show a mini player UI
}

// HTML template for the Web Playback SDK
const getPlayerHTML = (accessToken: string, playerName: string, initialVolume: number) => `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Spotify Player</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background: transparent;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
    }
    .hidden { display: none; }
    .player-ui {
      text-align: center;
      padding: 10px;
    }
    .track-name {
      font-size: 14px;
      font-weight: bold;
      margin-bottom: 4px;
    }
    .artist-name {
      font-size: 12px;
      opacity: 0.7;
    }
  </style>
</head>
<body>
  <div id="player-ui" class="player-ui hidden">
    <div class="track-name" id="track-name">Loading...</div>
    <div class="artist-name" id="artist-name"></div>
  </div>

  <script>
    // Check for EME support before loading SDK
    function checkEMESupport() {
      if (typeof navigator.requestMediaKeySystemAccess !== 'function') {
        return false;
      }
      // Check for Widevine (most common DRM)
      return navigator.requestMediaKeySystemAccess('com.widevine.alpha', [
        { initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] }
      ]).then(() => true).catch(() => {
        // Try clearkey as fallback check
        return navigator.requestMediaKeySystemAccess('org.w3.clearkey', [
          { initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] }
        ]).then(() => true).catch(() => false);
      });
    }

    // Send messages to React Native
    function sendMessage(type, data) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type, data }));
      }
    }

    // Check EME support first
    checkEMESupport().then(supported => {
      if (!supported) {
        sendMessage('error', 'EME not supported: This device cannot play protected content in-app. Use Spotify app instead.');
        return;
      }
      // Load SDK only if EME is supported
      var script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.onerror = function() {
        sendMessage('error', 'Failed to load Spotify SDK');
      };
      document.head.appendChild(script);
    }).catch(function() {
      sendMessage('error', 'EME check failed: Cannot verify DRM support');
    });
  </script>

  <script>
    // State tracking
    let deviceId = null;
    let currentState = null;
    let player = null;
    let lastPosition = 0;
    let lastTrackUri = null;

    // Send messages to React Native
    function sendMessage(type, data) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type, data }));
      }
    }

    // Handle commands from React Native
    window.handleCommand = function(command, params) {
      if (!player) {
        sendMessage('error', 'Player not initialized');
        return;
      }

      switch (command) {
        case 'play':
          if (params.uri) {
            // Use the Spotify Web API to start playback on this device
            fetch('https://api.spotify.com/v1/me/player/play?device_id=' + deviceId, {
              method: 'PUT',
              headers: {
                'Authorization': 'Bearer ${accessToken}',
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ uris: [params.uri] })
            }).then(response => {
              if (!response.ok && response.status !== 204) {
                return response.json().then(err => {
                  throw new Error(err.error?.message || 'Failed to start playback');
                });
              }
              sendMessage('playStarted', { uri: params.uri });
            }).catch(err => {
              sendMessage('error', err.message);
            });
          }
          break;

        case 'pause':
          player.pause().then(() => {
            sendMessage('paused', {});
          });
          break;

        case 'resume':
          player.resume().then(() => {
            sendMessage('resumed', {});
          });
          break;

        case 'seek':
          player.seek(params.position_ms).then(() => {
            sendMessage('seeked', { position_ms: params.position_ms });
          });
          break;

        case 'setVolume':
          player.setVolume(params.volume).then(() => {
            sendMessage('volumeChanged', { volume: params.volume });
          });
          break;

        case 'getState':
          player.getCurrentState().then(state => {
            sendMessage('state', formatState(state));
          });
          break;
      }
    };

    function formatState(state) {
      if (!state) {
        return {
          isReady: !!deviceId,
          isPlaying: false,
          isPaused: true,
          currentTrack: null,
          position_ms: 0,
          duration_ms: 0,
          volume: ${initialVolume},
          deviceId: deviceId
        };
      }

      const track = state.track_window?.current_track;
      return {
        isReady: true,
        isPlaying: !state.paused,
        isPaused: state.paused,
        currentTrack: track ? {
          id: track.id,
          name: track.name,
          artist: track.artists.map(a => a.name).join(', '),
          album: track.album.name,
          duration_ms: track.duration_ms,
          uri: track.uri
        } : null,
        position_ms: state.position,
        duration_ms: state.duration,
        volume: ${initialVolume},
        deviceId: deviceId
      };
    }

    // Initialize the Spotify Player
    window.onSpotifyWebPlaybackSDKReady = () => {
      player = new Spotify.Player({
        name: '${playerName}',
        getOAuthToken: cb => { cb('${accessToken}'); },
        volume: ${initialVolume}
      });

      // Ready event
      player.addListener('ready', ({ device_id }) => {
        deviceId = device_id;
        sendMessage('ready', { deviceId: device_id });
      });

      // Not ready event
      player.addListener('not_ready', ({ device_id }) => {
        sendMessage('notReady', { deviceId: device_id });
      });

      // State changes
      player.addListener('player_state_changed', state => {
        if (!state) return;
        
        currentState = state;
        const formattedState = formatState(state);
        sendMessage('stateChanged', formattedState);

        // Update UI
        const track = state.track_window?.current_track;
        if (track) {
          document.getElementById('track-name').textContent = track.name;
          document.getElementById('artist-name').textContent = track.artists.map(a => a.name).join(', ');
          document.getElementById('player-ui').classList.remove('hidden');
        }

        // Detect track end
        const trackUri = track?.uri;
        if (lastTrackUri && trackUri !== lastTrackUri && state.paused) {
          // Track changed while paused - previous track ended
          sendMessage('trackEnd', { lastTrackUri: lastTrackUri });
        }
        
        // Also detect end by position near duration while paused
        if (state.paused && state.position === 0 && lastPosition > 0 && lastTrackUri) {
          sendMessage('trackEnd', { lastTrackUri: lastTrackUri });
        }

        lastPosition = state.position;
        lastTrackUri = trackUri;
      });

      // Error handlers
      player.addListener('initialization_error', ({ message }) => {
        sendMessage('error', 'Initialization error: ' + message);
      });

      player.addListener('authentication_error', ({ message }) => {
        sendMessage('error', 'Authentication error: ' + message);
      });

      player.addListener('account_error', ({ message }) => {
        sendMessage('error', 'Account error (Premium required): ' + message);
      });

      player.addListener('playback_error', ({ message }) => {
        sendMessage('error', 'Playback error: ' + message);
      });

      // Connect
      player.connect().then(success => {
        if (success) {
          sendMessage('connected', {});
        } else {
          sendMessage('error', 'Failed to connect to Spotify');
        }
      });

      // Activate element for mobile browsers
      player.activateElement();
    };
  </script>
</body>
</html>
`;

const SpotifyWebPlayer = forwardRef<SpotifyWebPlayerRef, SpotifyWebPlayerProps>((props, ref) => {
  const {
    accessToken,
    playerName = 'MelodyMind',
    volume = 0.5,
    onReady,
    onNotReady,
    onPlayerStateChange,
    onTrackEnd,
    onError,
    showPlayer = false,
  } = props;

  const webViewRef = useRef<WebView>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [currentState, setCurrentState] = useState<SpotifyPlayerState>({
    isReady: false,
    isPlaying: false,
    isPaused: true,
    currentTrack: null,
    position_ms: 0,
    duration_ms: 0,
    volume: volume,
    deviceId: null,
  });

  // Send command to WebView
  const sendCommand = useCallback((command: string, params: any = {}) => {
    if (webViewRef.current) {
      const script = `window.handleCommand('${command}', ${JSON.stringify(params)});`;
      webViewRef.current.injectJavaScript(script);
    }
  }, []);

  // Handle messages from WebView
  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      const { type, data } = message;

      switch (type) {
        case 'ready':
          setIsReady(true);
          setIsLoading(false);
          setDeviceId(data.deviceId);
          setCurrentState(prev => ({ ...prev, isReady: true, deviceId: data.deviceId }));
          onReady?.(data.deviceId);
          break;

        case 'notReady':
          setIsReady(false);
          onNotReady?.();
          break;

        case 'stateChanged':
          setCurrentState(data);
          onPlayerStateChange?.(data);
          break;

        case 'trackEnd':
          onTrackEnd?.();
          break;

        case 'error':
          onError?.(data);
          break;

        case 'connected':
          setIsLoading(false);
          break;
      }
    } catch (e) {
      console.error('Failed to parse WebView message:', e);
    }
  }, [onReady, onNotReady, onPlayerStateChange, onTrackEnd, onError]);

  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    play: (trackUri: string) => sendCommand('play', { uri: trackUri }),
    pause: () => sendCommand('pause'),
    resume: () => sendCommand('resume'),
    seek: (position_ms: number) => sendCommand('seek', { position_ms }),
    setVolume: (vol: number) => sendCommand('setVolume', { volume: vol }),
    getState: () => currentState,
    getDeviceId: () => deviceId,
  }), [sendCommand, currentState, deviceId]);

  const html = getPlayerHTML(accessToken, playerName, volume);

  return (
    <View style={[styles.container, !showPlayer && styles.hidden]}>
      {isLoading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#1DB954" />
          <Text style={styles.loadingText}>Connecting to Spotify...</Text>
        </View>
      )}
      <WebView
        ref={webViewRef}
        source={{ html }}
        style={[styles.webview, !showPlayer && styles.hiddenWebview]}
        originWhitelist={['*']}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        onMessage={handleMessage}
        onError={(e: any) => {
          onError?.(`WebView error: ${e.nativeEvent.description}`);
        }}
      />
      {showPlayer && isReady && currentState.currentTrack && (
        <View style={styles.miniPlayer}>
          <Text style={styles.trackName} numberOfLines={1}>
            {currentState.currentTrack.name}
          </Text>
          <Text style={styles.artistName} numberOfLines={1}>
            {currentState.currentTrack.artist}
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
  },
  hidden: {
    height: 1,
    opacity: 0,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  hiddenWebview: {
    height: 1,
    width: 1,
    position: 'absolute',
    top: -1000,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  loadingText: {
    color: '#1DB954',
    marginLeft: 10,
    fontSize: 12,
  },
  miniPlayer: {
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#1DB954',
  },
  trackName: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  artistName: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    marginTop: 2,
  },
});

export default SpotifyWebPlayer;
