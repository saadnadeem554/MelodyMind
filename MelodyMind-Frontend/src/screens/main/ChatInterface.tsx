import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  FlatList,
  Modal,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ActivityIndicator,
  Keyboard,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../../constants/colors';
import { Chat, generateMockPlaylist } from '../../data/mockData';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { useAuth } from '../../contexts/AuthContext';
import { useChat, Message } from '../../contexts/ChatContext';
import { spotifyService } from '../../services/spotifyService';
import { voiceService } from '../../services/voiceService';
import { api } from '../../services/api';
import { GeneratedPlaylist } from '../../types/api';
import SpotifyRemotePlayer, { SpotifyRemotePlayerRef } from '../../components/SpotifyRemotePlayer';
import AgentThinkingDropdown from '../../components/AgentThinkingDropdown';
import { showAlert } from '../../components/CustomAlert';

// Ensure WebBrowser is ready for auth sessions
WebBrowser.maybeCompleteAuthSession();

const { height, width } = Dimensions.get('window');
const SCREEN_WIDTH = width;
const DRAWER_WIDTH = SCREEN_WIDTH * 0.75;
const IS_COMPACT_SCREEN = SCREEN_WIDTH < 390;
const HEADER_ICON_SIZE = IS_COMPACT_SCREEN ? 24 : 28;
const HEADER_SIDE_SIZE = IS_COMPACT_SCREEN ? 40 : 44;

interface ChatInterfaceProps {
  navigation: any;
}

export default function ChatInterface({ navigation }: ChatInterfaceProps) {
  const { user, logout } = useAuth();
  const { 
    messages, 
    chats, 
    isLoading, 
    isSending, 
    thinkingSteps,
    isThinking,
    loadChats, 
    selectChat: selectChatFromContext, 
    sendMessage, 
    uploadImage,
    uploadImageWithCaption,
    startNewChat,
    deleteChat,
  } = useChat();
  
  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isSpotifyConnected, setIsSpotifyConnected] = useState(false);
  const [exportingPlaylistId, setExportingPlaylistId] = useState<string | null>(null);
  const [exportedSpotifyUrl, setExportedSpotifyUrl] = useState<string | null>(null);
  const [switchingChat, setSwitchingChat] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);
  const [captionModalVisible, setCaptionModalVisible] = useState(false);
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
  const [imageCaption, setImageCaption] = useState('');
  const [isPlayingTrack, setIsPlayingTrack] = useState(false);
  const [showMiniPlayer, setShowMiniPlayer] = useState(false);
  const [currentlyPlayingUri, setCurrentlyPlayingUri] = useState<string | null>(null);
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const drawerAnimation = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const scrollViewRef = useRef<ScrollView>(null);
  const spotifyPlayerRef = useRef<SpotifyRemotePlayerRef>(null);

  // Load chats and check Spotify status when component mounts
  useEffect(() => {
    loadChats();
    checkSpotifyStatus();
  }, [loadChats]);

  // Check Spotify connection status
  const checkSpotifyStatus = async () => {
    try {
      const status = await spotifyService.getStatus();
      setIsSpotifyConnected(status.connected);
    } catch (error) {
      console.log('Failed to check Spotify status:', error);
      setIsSpotifyConnected(false);
    }
  };

  // Connect to Spotify using WebBrowser OAuth flow
  const handleSpotifyConnect = async () => {
    try {
      // Get authorization URL from backend
      const { authorization_url, state: initialState } = await spotifyService.connect();
      
      // Define the return URL for the app
      const returnUrl = 'melodymind://spotify/callback';
      
      // Open the auth session - this will return when the user is redirected back
      const result = await WebBrowser.openAuthSessionAsync(
        authorization_url,
        returnUrl
      );
      
      if (result.type === 'success' && result.url) {
        // Parse the callback URL to get the authorization code and state
        const url = new URL(result.url);
        const code = url.searchParams.get('code');
        const error = url.searchParams.get('error');
        // Use state from redirect URL if available, otherwise use initial state
        const state = url.searchParams.get('state') || initialState;
        
        if (error) {
          showAlert('Spotify Connection Failed', error);
          return;
        }
        
        if (code && state) {
          // Exchange the code for tokens via the backend callback
          try {
            await api.get(`/api/spotify/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
            // Refresh Spotify status
            await checkSpotifyStatus();
            showAlert('Success', 'Spotify account connected successfully!');
          } catch (callbackError) {
            console.error('Spotify callback error:', callbackError);
            showAlert('Error', 'Failed to complete Spotify connection');
          }
        } else {
          showAlert('Error', 'Missing authorization code or state');
        }
      } else if (result.type === 'cancel') {
        console.log('User cancelled Spotify auth');
      }
    } catch (error) {
      console.error('Spotify connect error:', error);
      showAlert('Error', 'Failed to connect to Spotify');
    }
  };

  // Export playlist to Spotify
  const handleExportToSpotify = async (playlist: GeneratedPlaylist, messageId: string) => {
    if (!isSpotifyConnected) {
      showAlert(
        'Connect Spotify',
        'You need to connect your Spotify account to export playlists.',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Connect', 
            onPress: handleSpotifyConnect
          },
        ]
      );
      return;
    }

    // Check if playlist has a database ID
    if (!playlist.id) {
      showAlert('Error', 'This playlist cannot be exported. Please try generating a new one.');
      return;
    }

    setExportingPlaylistId(messageId);
    try {
      // Use the actual playlist database ID for export
      const result = await spotifyService.exportPlaylist(playlist.id);
      
      if (result.success && result.spotify_url) {
        setExportedSpotifyUrl(result.spotify_url);
        showAlert(
          'Playlist Exported!',
          `${result.tracks_found} tracks added to Spotify.${result.tracks_not_found > 0 ? ` ${result.tracks_not_found} tracks couldn't be found.` : ''}`,
          [
            { text: 'OK', style: 'cancel' },
            { 
              text: 'Open in Spotify', 
              onPress: () => Linking.openURL(result.spotify_url!)
            }
          ]
        );
      } else {
        showAlert('Export Failed', result.error_message || 'Failed to export playlist');
      }
    } catch (error) {
      console.error('Export error:', error);
      showAlert('Error', 'Failed to export playlist to Spotify');
    } finally {
      setExportingPlaylistId(null);
    }
  };

  // Save a track to Liked Songs
  const handleSaveToLikedSongs = async (spotifyUri: string | undefined, title: string) => {
    if (!isSpotifyConnected) {
      showAlert(
        'Spotify Not Connected',
        'Connect your Spotify account to save tracks.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Connect', onPress: handleSpotifyConnect }
        ]
      );
      return;
    }

    if (!spotifyUri) {
      showAlert('Cannot Save', 'This track does not have a Spotify ID.');
      return;
    }

    // Extract track ID from URI (spotify:track:XXXX)
    const trackId = spotifyUri.split(':').pop();
    if (!trackId) {
      showAlert('Error', 'Invalid track format.');
      return;
    }

    setSavingTrackId(spotifyUri);
    try {
      const result = await spotifyService.saveToLikedSongs(trackId);
      
      if (result.success) {
        showAlert(
          result.already_saved ? '💚 Already Saved' : '💚 Saved!',
          result.message
        );
      } else {
        showAlert('Error', 'Failed to save track.');
      }
    } catch (error: any) {
      console.error('Save to liked songs error:', error);
      // Check for auth errors (401)
      const isAuthError = error?.status === 401 || 
                          error?.detail?.toLowerCase()?.includes('auth') ||
                          error?.detail?.toLowerCase()?.includes('expired');
      if (isAuthError) {
        setIsSpotifyConnected(false);
        showAlert(
          'Spotify Session Expired',
          'Your Spotify session has expired. Please reconnect.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Reconnect', onPress: handleSpotifyConnect }
          ]
        );
      } else {
        showAlert('Error', error?.detail || 'Failed to save track to Liked Songs.');
      }
    } finally {
      setSavingTrackId(null);
    }
  };

  // Play a track via Spotify Web API (no app opening)
  const handlePlayTrack = async (spotifyUri: string | undefined, title: string, artist: string) => {
    if (!isSpotifyConnected) {
      showAlert(
        'Spotify Not Connected',
        'Connect your Spotify account to play tracks.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Connect', onPress: handleSpotifyConnect }
        ]
      );
      return;
    }

    if (!spotifyUri) {
      showAlert('Cannot Play', 'This track does not have Spotify playback available.');
      return;
    }

    try {
      setCurrentlyPlayingUri(spotifyUri);
      setShowMiniPlayer(true);
      
      // Try to play via the SpotifyRemotePlayer ref
      if (spotifyPlayerRef.current) {
        const success = await spotifyPlayerRef.current.play(spotifyUri);
        if (success) {
          setIsPlayingTrack(true);
          console.log(`Playing: ${title} by ${artist}`);
        } else {
          showAlert(
            'Playback Failed',
            'Please open Spotify and start playing something first, then try again. Spotify needs an active device.',
            [{ text: 'OK' }]
          );
          setCurrentlyPlayingUri(null);
          setShowMiniPlayer(false);
        }
      } else {
        // Direct API call as fallback
        await spotifyService.playTrack(spotifyUri);
        setIsPlayingTrack(true);
        console.log(`Playing: ${title} by ${artist}`);
      }
    } catch (error: any) {
      console.error('Failed to play track:', error);
      showAlert(
        'Playback Failed',
        'Please open Spotify and start playing something first, then try again. Spotify needs an active device.',
        [{ text: 'OK' }]
      );
      setCurrentlyPlayingUri(null);
    }
  };

  // Handle Spotify player state changes
  const handleSpotifyStateChange = (state: any) => {
    if (state) {
      setIsPlayingTrack(state.is_playing);
      // Show player if there's a track loaded
      if (state.item?.uri || state.track_uri) {
        setCurrentlyPlayingUri(state.item?.uri || state.track_uri);
        setShowMiniPlayer(true);
      }
    }
  };

  // Handle track end
  const handleSpotifyTrackEnd = () => {
    setIsPlayingTrack(false);
    setCurrentlyPlayingUri(null);
    setShowMiniPlayer(false);
  };

  // Scroll to bottom when messages change
  useEffect(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [messages]);

  const handleLogout = async () => {
    showAlert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            setIsLoggingOut(true);
            try {
              await logout();
            } catch (error) {
              console.error('Logout error:', error);
            } finally {
              setIsLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  const toggleDrawer = () => {
    const toValue = isDrawerOpen ? -DRAWER_WIDTH : 0;
    
    Animated.timing(drawerAnimation, {
      toValue,
      duration: 300,
      useNativeDriver: true,
    }).start();
    
    setIsDrawerOpen(!isDrawerOpen);
  };

  const handleSend = async () => {
    if (!inputText.trim() || isSending) return;

    const messageText = inputText;
    setInputText('');
    
    // Send message via context (handles API call and state updates)
    await sendMessage(messageText);
  };

  const handleVoiceInput = () => {
    // Toggle recording
    if (!isRecording) {
      startRecording();
    } else {
      stopRecording();
    }
  };

  useEffect(() => {
    // No transcription here — we record audio and send to backend.
    // cleanup placeholder (nothing to cleanup for expo-av recording ref here)
    return () => {
      // nothing to cleanup
    };
  }, []);

  // Recording using expo-av Audio. We'll record and upload the audio file to backend.
  const recordingRef = useRef<any>(null);

  const startRecording = async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        showAlert('Permission denied', 'Microphone permission is required for voice input.');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync((Audio as any).RECORDING_OPTIONS_PRESET_HIGH_QUALITY);
      await recording.startAsync();
      recordingRef.current = recording;
      setIsRecording(true);
      console.log('Recording started');
    } catch (err) {
      console.error('Failed to start recording', err);
      showAlert('Error', 'Could not start recording');
    }
  };

  const stopRecording = async () => {
    try {
      const recording = recordingRef.current;
      if (!recording) return;

      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      recordingRef.current = null;
      setIsRecording(false);
      console.log('Recording stopped, uri:', uri);

      // Transcribe the audio
      if (uri) {
        setIsTranscribing(true);
        try {
          const result = await voiceService.transcribeAudio(uri, 'm4a');
          if (result && result.transcript && result.transcript.trim()) {
            setInputText(result.transcript);
          }
        } catch (err) {
          console.error('Transcription failed', err);
          showAlert('Transcription Error', 'Could not transcribe audio. Please try again or type your message.');
        } finally {
          setIsTranscribing(false);
        }
      }
    } catch (err) {
      console.warn('Error stopping recording', err);
      setIsRecording(false);
      setIsTranscribing(false);
    }
  };

  const uploadRecordedAudio = async (uri: string, pendingId?: string) => {
    try {
      // Replace with your backend endpoint
      const uploadUrl = 'https://your-backend.example.com/upload-audio';

      const formData: any = new FormData();
      const filename = uri.split('/').pop() || `voice_${Date.now()}.m4a`;
      const fileType = 'audio/x-m4a';
      formData.append('file', {
        uri,
        name: filename,
        type: fileType,
      } as any);

      console.log('Uploading audio to backend...', uploadUrl);

      const resp = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          // Note: Do not set Content-Type; let the browser/React Native set the correct boundary for multipart
        } as any,
        body: formData,
      });

      if (!resp.ok) {
        console.warn('Upload failed', resp.status);
        showAlert('Upload failed', `Server responded with ${resp.status}`);
        return;
      }

      const json = await resp.json();
      console.log('Upload response:', json);

      const hosted = json?.url ?? uri;

      if (pendingId) {
        // update the pending audio message with hosted url and clear pending flag
        setMessages(prev => prev.map(m => m.id === pendingId ? { ...m, audioUri: hosted, pending: false } : m));
      } else {
        const userMessage: Message = {
          id: Date.now().toString(),
          type: 'user',
          content: '',
          audioUri: hosted,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, userMessage]);
      }

      // Optionally trigger AI response or backend-driven follow-up here
      setTimeout(() => {
        const playlist = generateMockPlaylist('[voice input]');
        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          type: 'ai',
          content: `I've created a playlist for your voice message!`,
          playlist,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, aiMessage]);
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
      }, 1000);
    } catch (err) {
      console.error('Error uploading audio', err);
      showAlert('Upload error', 'There was an error uploading the audio file.');
    }
  };

  // Image picker functions
  const openImagePicker = () => {
    setImageModalVisible(true);
  };

  const pickImageFromLibrary = async () => {
    setImageModalVisible(false);
    
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setSelectedImageUri(result.assets[0].uri);
      setCaptionModalVisible(true);
    }
  };

  const takePhoto = async () => {
    setImageModalVisible(false);
    
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setSelectedImageUri(result.assets[0].uri);
      setCaptionModalVisible(true);
    }
  };

  const handleImageUploadWithCaption = async () => {
    if (!selectedImageUri) return;

    setCaptionModalVisible(false);
    
    try {
      await uploadImageWithCaption(selectedImageUri, imageCaption.trim() || undefined);
      
      // Reset state
      setSelectedImageUri(null);
      setImageCaption('');
    } catch (error) {
      console.error('Failed to upload image with caption:', error);
      showAlert('Error', 'Failed to upload image. Please try again.');
    }
  };

  const cancelImageUpload = () => {
    setCaptionModalVisible(false);
    setSelectedImageUri(null);
    setImageCaption('');
  };

  // Transcription flow removed — we upload audio to backend instead.

  // Animated pulse component for recording indicator
  function AnimatedPulse() {
    const scale = useRef(new Animated.Value(1)).current;
    useEffect(() => {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.4, duration: 600, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }, [scale]);

    return (
      <Animated.View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF4D4D', transform: [{ scale }] }} />
    );
  }

  const handleImageUpload = () => {
    setImageModalVisible(true);
  };

  

  // Stop current recording and upload immediately
  const sendRecordingNow = async () => {
    try {
      const recording = recordingRef.current;
      if (!recording) {
        showAlert('Not recording', 'There is no active recording to send.');
        return;
      }

      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      recordingRef.current = null;
      setIsRecording(false);

      if (uri) {
        // Upload immediately (no pending preview)
        await uploadRecordedAudio(uri);
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
      }
    } catch (err) {
      console.error('Error sending recording', err);
      showAlert('Error', 'Could not send recording.');
      setIsRecording(false);
    }
  };

  // Playback helpers
  const soundRef = useRef<any>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const handlePlayAudio = async (uri: string, id: string) => {
    try {
      if (playingId === id) {
        // stop
        await soundRef.current?.stopAsync();
        await soundRef.current?.unloadAsync();
        soundRef.current = null;
        setPlayingId(null);
        return;
      }

      // stop previous
      if (soundRef.current) {
        try { await soundRef.current.stopAsync(); await soundRef.current.unloadAsync(); } catch (e) {}
        soundRef.current = null;
      }

      const { sound } = await Audio.Sound.createAsync({ uri });
      soundRef.current = sound;
      setPlayingId(id);
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status: any) => {
        if (status?.didJustFinish) {
          try { soundRef.current?.unloadAsync(); } catch (e) {}
          soundRef.current = null;
          setPlayingId(null);
        }
      });
    } catch (err) {
      console.error('Error playing audio', err);
      setPlayingId(null);
    }
  };

  const selectChat = async (chatId: string) => {
    toggleDrawer();
    setSwitchingChat(true);
    try {
      await selectChatFromContext(chatId);
    } finally {
      setSwitchingChat(false);
    }
  };

  const handleNewChat = () => {
    toggleDrawer();
    startNewChat();
  };

  const handleDeleteChat = (chatId: string, title: string) => {
    showAlert(
      'Delete Chat',
      `Are you sure you want to delete "${title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteChat(chatId);
            } catch (error) {
              showAlert('Error', 'Failed to delete chat');
            }
          },
        },
      ]
    );
  };

  const renderMessage = (message: Message) => {
    const isUser = message.type === 'user';
    const hasPlaylist = message.playlist && message.playlist.songs && message.playlist.songs.length > 0;
    const isExporting = exportingPlaylistId === message.id;

    return (
      <View
        key={message.id}
        style={[
          styles.messageBubble,
          isUser ? styles.userMessage : styles.aiMessage,
        ]}
      >
        <View
          style={[
            styles.messageContent,
            isUser ? styles.userMessageContent : styles.aiMessageContent,
            !isUser && hasPlaylist ? styles.messageContentWide : null,
          ]}
        >
          {message.content ? (
            <Text style={[styles.messageText, isUser ? styles.userMessageText : styles.aiMessageText]}>
              {message.content}
            </Text>
          ) : null}
          
          {hasPlaylist && (
            <View style={styles.playlistCard}>
              <View style={styles.playlistHeader}>
                <MaterialCommunityIcons name="playlist-music" size={24} color={Colors.primary} />
                <View style={styles.playlistHeaderText}>
                  <Text style={styles.playlistTitle}>{message.playlist!.title}</Text>
                  {message.playlist!.description && (
                    <Text style={styles.playlistDescription} numberOfLines={2}>
                      {message.playlist!.description}
                    </Text>
                  )}
                </View>
              </View>
              
              {message.playlist!.songs.map((song, index) => {
                const isCurrentlyPlaying = currentlyPlayingUri === song.spotify_uri;
                const isSavingThisTrack = savingTrackId === song.spotify_uri;
                return (
                  <View 
                    key={song.id || `song-${index}`} 
                    style={[styles.songItemContainer, isCurrentlyPlaying && styles.songItemPlaying]}
                  >
                    <TouchableOpacity 
                      style={styles.songItemContent}
                      onPress={() => handlePlayTrack(song.spotify_uri, song.title, song.artist)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.songNumber}>{index + 1}</Text>
                      {song.cover_image && (
                        <Image 
                          source={{ uri: song.cover_image }} 
                          style={styles.songCover}
                        />
                      )}
                      <View style={styles.songInfo}>
                        <Text style={[styles.songTitle, isCurrentlyPlaying && styles.songTitlePlaying]} numberOfLines={1}>
                          {song.title}
                        </Text>
                        <Text style={styles.songArtist} numberOfLines={1}>{song.artist}</Text>
                      </View>
                    </TouchableOpacity>
                    <View style={styles.songActions}>
                      <TouchableOpacity
                        style={styles.likeButton}
                        onPress={() => handleSaveToLikedSongs(song.spotify_uri, song.title)}
                        disabled={isSavingThisTrack}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        {isSavingThisTrack ? (
                          <ActivityIndicator size={16} color="#1DB954" />
                        ) : (
                          <MaterialCommunityIcons name="heart-plus-outline" size={20} color="#1DB954" />
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.playButton}
                        onPress={() => handlePlayTrack(song.spotify_uri, song.title, song.artist)}
                      >
                        <MaterialCommunityIcons 
                          name={isCurrentlyPlaying && isPlayingTrack ? "pause-circle" : "play-circle"} 
                          size={28} 
                          color={isCurrentlyPlaying ? "#1DB954" : Colors.primary} 
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
              
              <View style={styles.playlistActions}>
                <TouchableOpacity 
                  style={[styles.spotifyExportButton, isExporting && styles.buttonDisabled]}
                  onPress={() => handleExportToSpotify(message.playlist!, message.id)}
                  disabled={isExporting}
                >
                  {isExporting ? (
                    <ActivityIndicator size="small" color="#1DB954" />
                  ) : (
                    <MaterialCommunityIcons name="spotify" size={20} color="#1DB954" />
                  )}
                  <Text style={styles.spotifyExportButtonText}>
                    {isExporting ? 'Exporting...' : 'Export to Spotify'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          
          {/* Show placeholder if playlist exists but has no songs */}
          {message.playlist && (!message.playlist.songs || message.playlist.songs.length === 0) && (
            <View style={styles.playlistCard}>
              <View style={styles.playlistHeader}>
                <MaterialCommunityIcons name="playlist-music" size={24} color={Colors.textSecondary} />
                <Text style={styles.playlistTitleEmpty}>Playlist generation failed</Text>
              </View>
              <Text style={styles.playlistEmptyText}>
                Unable to generate songs for this request. Please try again with a different description.
              </Text>
            </View>
          )}
          
          {message.imageUri ? (
            <View>
              <TouchableOpacity onPress={() => message.imageUri && setImageViewerUri(message.imageUri)} style={styles.imageThumbnailWrapper}>
                <Image 
                  source={{ uri: message.imageUri }} 
                  style={styles.imageThumbnail}
                />
              </TouchableOpacity>
              {message.pending ? (
                <View style={styles.pendingControls}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                  <Text style={styles.pendingText}>Uploading image...</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {message.audioUri ? (
            <View style={{ marginTop: 8 }}>
              <View style={styles.audioRow}>
                <TouchableOpacity onPress={() => handlePlayAudio(message.audioUri!, message.id)} style={styles.playButton}>
                  <MaterialCommunityIcons name={playingId === message.id ? 'pause' : 'play'} size={18} color={Colors.text} />
                </TouchableOpacity>
                <Text style={styles.audioLabel}>Voice message</Text>
              </View>
              
            </View>
          ) : null}
          
          <Text style={[styles.timestamp, isUser ? styles.userTimestamp : styles.aiTimestamp]}>
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      
      {/* Spotify Remote Player - controls playback without leaving app */}
      {isSpotifyConnected && showMiniPlayer && (
        <SpotifyRemotePlayer
          ref={spotifyPlayerRef}
          pollState={showMiniPlayer}
          pollInterval={5000}
          onStateChange={handleSpotifyStateChange}
          onTrackEnd={handleSpotifyTrackEnd}
          onDismiss={() => setShowMiniPlayer(false)}
          showPlayer={true}
          style={styles.spotifyPlayer}
        />
      )}
      
      <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={toggleDrawer} style={styles.menuButton}>
          <MaterialCommunityIcons name="menu" size={HEADER_ICON_SIZE} color={Colors.text} />
        </TouchableOpacity>
        <Text
          style={styles.headerTitle}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          M E L O D Y M I N D
        </Text>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => navigation.navigate('TalkToDJ')}
        >
          <Image
            source={require('../../services/talkToDJLogo.png')}
            style={styles.headerDJLogo}
            resizeMode="contain"
          />
        </TouchableOpacity>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map(renderMessage)}
          
          {/* Agent Thinking Dropdown */}
          {(isThinking || thinkingSteps.length > 0) && (
            <AgentThinkingDropdown
              steps={thinkingSteps}
              isThinking={isThinking}
            />
          )}
        </ScrollView>

        {/* Input Area */}
        <View style={styles.inputContainer}>
          {/* Show image picker and text input only when NOT recording */}
          {!isRecording && !isTranscribing && (
            <>
              <TouchableOpacity onPress={openImagePicker} style={styles.iconButton}>
                <MaterialCommunityIcons name="image" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
              
              <TextInput
                style={styles.input}
                placeholder="Describe your music mood..."
                placeholderTextColor={Colors.textSecondary}
                value={inputText}
                onChangeText={setInputText}
                onFocus={() => {
                  setTimeout(() => {
                    scrollViewRef.current?.scrollToEnd({ animated: true });
                  }, 100);
                }}
                multiline
                maxLength={500}
              />
            </>
          )}
          
          {/* Recording/Transcribing state - centered mic with label */}
          {(isRecording || isTranscribing) && (
            <View style={styles.recordingContainer}>
              {isTranscribing ? (
                <>
                  <ActivityIndicator size={28} color={Colors.primary} />
                  <Text style={styles.recordingLabel}>Transcribing...</Text>
                </>
              ) : (
                <>
                  <View style={styles.recordingIndicator}>
                    <MaterialCommunityIcons name="microphone" size={28} color="#FF4D4D" />
                    <AnimatedPulse />
                  </View>
                  <Text style={styles.recordingLabel}>Recording... Tap to stop</Text>
                </>
              )}
            </View>
          )}
          
          {/* Mic button - always visible but changes appearance */}
          <TouchableOpacity 
            onPress={handleVoiceInput} 
            style={[
              styles.iconButton,
              isRecording && styles.recordingMicButton
            ]}
            disabled={isTranscribing}
          >
            {!isRecording && !isTranscribing && (
              <MaterialCommunityIcons name="microphone" size={24} color={Colors.primary} />
            )}
            {isRecording && (
              <MaterialCommunityIcons name="stop" size={24} color="#FF4D4D" />
            )}
          </TouchableOpacity>
          
          {/* Send button - only show when not recording and has text */}
          {!isRecording && !isTranscribing && (
            <TouchableOpacity
              onPress={handleSend}
              style={[styles.sendButton, !inputText.trim() || isSending ? styles.sendButtonDisabled : null]}
              disabled={!inputText.trim() || isSending}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={Colors.textSecondary} />
              ) : (
                <MaterialCommunityIcons
                  name="send"
                  size={20}
                  color={inputText.trim() ? Colors.background : Colors.textSecondary}
                />
              )}
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Chat Switching Loading Modal */}
      <Modal
        visible={switchingChat}
        transparent
        animationType="fade"
      >
        <View style={styles.switchingModalOverlay}>
          <View style={styles.switchingModalContent}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.switchingModalText}>Loading chat...</Text>
          </View>
        </View>
      </Modal>

      {/* Image Picker Modal - Dark Themed */}
      <Modal
        visible={imageModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setImageModalVisible(false)}
      >
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setImageModalVisible(false)} />
        <View style={styles.modalContent}>
          <TouchableOpacity style={styles.modalButton} onPress={pickImageFromLibrary}>
            <MaterialCommunityIcons name="image" size={24} color={Colors.primary} style={{ marginRight: 12 }} />
            <Text style={styles.modalButtonText}>Choose from Gallery</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.modalButton} onPress={takePhoto}>
            <MaterialCommunityIcons name="camera" size={24} color={Colors.primary} style={{ marginRight: 12 }} />
            <Text style={styles.modalButtonText}>Take Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.modalCancel} onPress={() => setImageModalVisible(false)}>
            <Text style={styles.modalCancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Image Viewer Modal */}
      <Modal
        visible={!!imageViewerUri}
        transparent
        animationType="fade"
        onRequestClose={() => setImageViewerUri(null)}
      >
        <TouchableOpacity style={styles.viewerOverlay} activeOpacity={1} onPress={() => setImageViewerUri(null)} />
        <View style={styles.viewerContent}>
          {imageViewerUri && (
            <Image source={{ uri: imageViewerUri }} style={styles.viewerImage} resizeMode="contain" />
          )}
          <TouchableOpacity style={styles.viewerClose} onPress={() => setImageViewerUri(null)}>
            <Text style={styles.viewerCloseText}>Close</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Caption Modal */}
      <Modal
        visible={captionModalVisible}
        transparent
        animationType="slide"
        onRequestClose={cancelImageUpload}
      >
        <View style={styles.captionModalOverlay}>
          <View style={styles.captionModalContent}>
            <Text style={styles.captionModalTitle}>Add a caption (optional)</Text>
            
            {selectedImageUri && (
              <Image 
                source={{ uri: selectedImageUri }} 
                style={styles.captionImagePreview} 
                resizeMode="cover"
              />
            )}
            
            <TextInput
              style={styles.captionInput}
              placeholder="Describe what's in the image or how you're feeling..."
              placeholderTextColor={Colors.textSecondary}
              value={imageCaption}
              onChangeText={setImageCaption}
              multiline
              maxLength={500}
              textAlignVertical="top"
            />
            
            <Text style={styles.captionCounter}>
              {imageCaption.length}/500
            </Text>
            
            <View style={styles.captionModalButtons}>
              <TouchableOpacity 
                style={[styles.captionModalButton, styles.captionCancelButton]} 
                onPress={cancelImageUpload}
              >
                <Text style={styles.captionCancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.captionModalButton, styles.captionSendButton]} 
                onPress={handleImageUploadWithCaption}
              >
                <Text style={styles.captionSendButtonText}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Drawer Overlay */}
      {isDrawerOpen && (
        <TouchableOpacity
          style={styles.drawerOverlay}
          activeOpacity={1}
          onPress={toggleDrawer}
        />
      )}

      {/* Drawer */}
      <Animated.View
        style={[
          styles.drawer,
          {
            transform: [{ translateX: drawerAnimation }],
          },
        ]}
      >
        <TouchableOpacity 
          style={styles.drawerHeader}
          onPress={() => {
            toggleDrawer();
            navigation.navigate('Profile');
          }}
          activeOpacity={0.7}
        >
          <View style={styles.drawerLogoWrapper}>
            <Image
              source={require('../../../assets/logo.png')}
              style={styles.drawerLogo}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.drawerTitle}>M E L O D Y M I N D</Text>
          {user && (
            <Text style={styles.drawerEmail}>{user.email}</Text>
          )}
          <View style={styles.profileHint}>
            <MaterialCommunityIcons name="chevron-right" size={16} color={Colors.textSecondary} />
            <Text style={styles.profileHintText}>View Profile</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.drawerSection}>
          <Text style={styles.drawerSectionTitle}>Previous Chats</Text>
          
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.loadingText}>Loading chats...</Text>
            </View>
          ) : chats.length === 0 ? (
            <View style={styles.emptyChatsContainer}>
              <MaterialCommunityIcons name="chat-outline" size={40} color={Colors.textSecondary} />
              <Text style={styles.emptyChatsText}>No previous chats</Text>
              <Text style={styles.emptyChatsSubtext}>Start a conversation!</Text>
            </View>
          ) : (
            <FlatList
              data={chats}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <View style={styles.chatItemContainer}>
                  <TouchableOpacity
                    style={styles.chatItem}
                    onPress={() => selectChat(item.id)}
                  >
                    <View style={styles.chatIcon}>
                      <MaterialCommunityIcons name="playlist-music" size={24} color={Colors.primary} />
                    </View>
                    <View style={styles.chatInfo}>
                      <Text style={styles.chatTitle} numberOfLines={1}>{item.title}</Text>
                      <Text style={styles.chatLastMessage} numberOfLines={1}>
                        {item.last_message_preview || 'No messages yet'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.chatDeleteButton}
                    onPress={() => handleDeleteChat(item.id, item.title)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialCommunityIcons name="trash-can-outline" size={20} color="#FF4D4D" />
                  </TouchableOpacity>
                </View>
              )}
            />
          )}
        </View>

        {/* Features Section */}
        <View style={styles.drawerFeaturesSection}>
          <Text style={styles.drawerSectionTitle}>Features</Text>
          <TouchableOpacity
            style={styles.featureButton}
            onPress={() => {
              toggleDrawer();
              navigation.navigate('StemSeparation');
            }}
          >
            <MaterialCommunityIcons name="tune-vertical" size={24} color={Colors.primary} />
            <Text style={styles.featureButtonText}>Stem Separation</Text>
            <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.drawerFooter}>
          <TouchableOpacity style={styles.newChatButton} onPress={handleNewChat}>
            <MaterialCommunityIcons name="plus-circle" size={24} color={Colors.primary} />
            <Text style={styles.newChatButtonText}>New Chat</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.logoutButton} 
            onPress={handleLogout}
            disabled={isLoggingOut}
          >
            <MaterialCommunityIcons name="logout" size={24} color="#FF4D4D" />
            <Text style={styles.logoutButtonText}>
              {isLoggingOut ? 'Logging out...' : 'Logout'}
            </Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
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
    paddingHorizontal: IS_COMPACT_SCREEN ? 12 : 16,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuButton: {
    width: HEADER_SIDE_SIZE,
    height: HEADER_SIDE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8,
  },
  headerLogo: {
    width: IS_COMPACT_SCREEN ? 24 : 28,
    height: IS_COMPACT_SCREEN ? 24 : 28,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: IS_COMPACT_SCREEN ? 12 : 14,
    fontWeight: '300',
    color: Colors.text,
    letterSpacing: IS_COMPACT_SCREEN ? 3 : 6,
    textAlign: 'center',
  },
  headerButton: {
    width: HEADER_SIDE_SIZE,
    height: HEADER_SIDE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerDJLogo: {
    width: IS_COMPACT_SCREEN ? 24 : 28,
    height: IS_COMPACT_SCREEN ? 24 : 28,
  },
  chatContainer: {
    flex: 1,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    paddingVertical: 18,
    paddingHorizontal: 14,
  },
  messageBubble: {
    width: '100%',
    marginBottom: 18,
    alignItems: 'flex-start',
  },
  userMessage: {
    alignItems: 'flex-end',
  },
  aiMessage: {
    alignItems: 'flex-start',
  },
  messageContent: {
    maxWidth: '85%',
  },
  messageContentWide: {
    maxWidth: '100%',
    width: '100%',
    alignSelf: 'stretch',
  },
  aiMessageContent: {
    alignItems: 'flex-start',
  },
  userMessageContent: {
    alignItems: 'flex-end',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 21,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: 'hidden',
  },
  aiMessageText: {
    color: Colors.text,
    backgroundColor: Colors.aiMessage,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  userMessageText: {
    color: Colors.background,
    backgroundColor: Colors.userMessage,
  },
  timestamp: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 6,
    paddingHorizontal: 2,
  },
  aiTimestamp: {
    textAlign: 'left',
  },
  userTimestamp: {
    textAlign: 'right',
  },
  playlistCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 14,
    padding: 14,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    width: '100%',
    alignSelf: 'stretch',
  },
  playlistHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  playlistHeaderText: {
    flex: 1,
    marginLeft: 8,
  },
  playlistTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
  },
  playlistTitleEmpty: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginLeft: 8,
  },
  playlistDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  playlistEmptyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
    fontStyle: 'italic',
  },
  songItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  songItemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  songItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  songActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  likeButton: {
    padding: 4,
  },
  playButton: {
    padding: 2,
  },
  songItemPlaying: {
    backgroundColor: 'rgba(29, 185, 84, 0.1)',
    borderRadius: 8,
    marginHorizontal: -4,
    paddingHorizontal: 4,
  },
  songNumber: {
    fontSize: 14,
    color: Colors.textSecondary,
    width: 24,
  },
  songCover: {
    width: 40,
    height: 40,
    borderRadius: 8,
    marginRight: 8,
    backgroundColor: Colors.surface,
  },
  songInfo: {
    flex: 1,
    marginLeft: 8,
  },
  songTitle: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: '600',
  },
  songTitlePlaying: {
    color: '#1DB954',
  },
  songArtist: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  playlistActions: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 8,
  },
  playlistPlayButton: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
  },
  playlistPlayButtonText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  spotifyExportButton: {
    flexDirection: 'row',
    backgroundColor: 'rgba(29, 185, 84, 0.15)',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
    borderWidth: 1,
    borderColor: '#1DB954',
  },
  spotifyExportButtonText: {
    color: '#1DB954',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
    letterSpacing: 0.2,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  iconButton: {
    padding: 8,
    justifyContent: 'center',
  },
  recordingMicButton: {
    backgroundColor: 'rgba(255, 77, 77, 0.15)',
    borderRadius: 20,
  },
  recordingContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    marginHorizontal: 8,
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recordingLabel: {
    color: Colors.textSecondary,
    fontSize: 14,
    marginLeft: 8,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    marginHorizontal: 8,
    color: Colors.text,
    fontSize: 15,
    maxHeight: 100,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D9D9DB',
  },
  sendButtonDisabled: {
    backgroundColor: Colors.secondary,
  },
  drawerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.overlay,
  },
  drawer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: Colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  drawerHeader: {
    paddingHorizontal: 22,
    paddingVertical: 24,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    alignItems: 'center',
  },
  drawerLogoWrapper: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerLogo: {
    width: 76,
    height: 76,
  },
  drawerTitle: {
    fontSize: 13,
    fontWeight: '300',
    color: Colors.text,
    marginTop: 12,
    letterSpacing: 3,
  },
  drawerEmail: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  profileHint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 14,
  },
  profileHintText: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginLeft: 4,
    fontWeight: '500',
  },
  drawerSection: {
    flex: 1,
    paddingTop: 16,
  },
  drawerFeaturesSection: {
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  featureButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginHorizontal: 16,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featureButtonText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
    marginLeft: 12,
  },
  drawerSectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    paddingHorizontal: 16,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1.3,
  },
  chatItemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  chatItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  chatDeleteButton: {
    padding: 12,
    marginRight: 8,
  },
  chatIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  chatInfo: {
    flex: 1,
  },
  chatTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 3,
  },
  chatLastMessage: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  newChatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  newChatButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primary,
    marginLeft: 8,
    letterSpacing: 0.3,
  },
  drawerFooter: {
    marginTop: 'auto',
    paddingBottom: 24,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: 'rgba(255, 77, 77, 0.1)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 77, 77, 0.3)',
  },
  logoutButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FF4D4D',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  modalContent: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.surface,
    padding: 16,
    paddingBottom: 32,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  modalButton: {
    flexDirection: 'row',
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalButtonText: {
    fontSize: 16,
    color: Colors.text,
    fontWeight: '500',
  },
  modalCancel: {
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  modalCancelText: {
    fontSize: 16,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  switchingModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchingModalContent: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  switchingModalText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '500',
    marginTop: 16,
  },
  pendingControls: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  pendingText: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginLeft: 8,
  },
  debugText: {
    color: '#ff6b6b',
    fontSize: 11,
    fontStyle: 'italic',
    padding: 8,
    backgroundColor: '#2a2a2a',
    borderRadius: 4,
  },
  pendingButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: Colors.primary,
    borderRadius: 8,
    marginRight: 8,
  },
  pendingButtonText: {
    color: Colors.text,
    fontWeight: '600',
  },
  pendingCancel: {
    backgroundColor: Colors.surfaceLight,
  },
  pendingCancelText: {
    color: Colors.textSecondary,
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  audioLabel: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  recordingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recordingText: {
    color: Colors.textSecondary,
    marginLeft: 8,
  },
  imageThumbnailWrapper: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  imageThumbnail: {
    width: 140,
    height: 100,
    borderRadius: 8,
    backgroundColor: Colors.surfaceLight,
  },
  viewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  viewerContent: {
    position: 'absolute',
    top: 60,
    bottom: 60,
    left: 20,
    right: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImage: {
    width: '100%',
    height: '85%',
    borderRadius: 12,
  },
  viewerClose: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 24,
    backgroundColor: Colors.surface,
    borderRadius: 8,
  },
  viewerCloseText: {
    color: Colors.text,
    fontWeight: '600',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    color: Colors.textSecondary,
    marginTop: 8,
    fontSize: 14,
  },
  emptyChatsContainer: {
    padding: 30,
    alignItems: 'center',
  },
  emptyChatsText: {
    color: Colors.textSecondary,
    marginTop: 12,
    fontSize: 16,
    fontWeight: '500',
  },
  emptyChatsSubtext: {
    color: Colors.textSecondary,
    marginTop: 4,
    fontSize: 14,
  },
  captionModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  captionModalContent: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 20,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  captionModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 15,
    textAlign: 'center',
  },
  captionImagePreview: {
    width: '100%',
    height: 150,
    borderRadius: 8,
    marginBottom: 15,
  },
  captionInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.background,
    minHeight: 80,
    maxHeight: 120,
    marginBottom: 8,
  },
  captionCounter: {
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'right',
    marginBottom: 20,
  },
  captionModalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  captionModalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  captionCancelButton: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  captionSendButton: {
    backgroundColor: Colors.primary,
  },
  captionCancelButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  captionSendButtonText: {
    color: Colors.background,
    fontSize: 16,
    fontWeight: '600',
  },
  spotifyPlayer: {
    // Player is now self-positioning (absolute), just ensure it's above other content
    zIndex: 100,
  },
});
