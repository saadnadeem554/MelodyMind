import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  Platform,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { spotifyService } from '../../services/spotifyService';
import { UserMusicProfileResponse, TopArtist } from '../../types/api';
import { showAlert } from '../../components/CustomAlert';

interface ProfileScreenProps {
  navigation: any;
}

export default function ProfileScreen({ navigation }: ProfileScreenProps) {
  const { user, logout } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [musicProfile, setMusicProfile] = useState<UserMusicProfileResponse | null>(null);
  const [isSpotifyConnected, setIsSpotifyConnected] = useState(false);

  useEffect(() => {
    loadProfileData();
  }, []);

  const loadProfileData = async () => {
    setIsLoading(true);
    try {
      // Check Spotify connection
      const status = await spotifyService.getStatus();
      setIsSpotifyConnected(status.connected);
      
      if (status.connected) {
        // Load music profile data from Spotify
        try {
          const profile = await spotifyService.getMusicProfile();
          setMusicProfile(profile);
        } catch (error) {
          console.log('Failed to load music profile:', error);
        }
      }
    } catch (error) {
      console.log('Failed to load profile data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConnectSpotify = async () => {
    try {
      const { authorization_url } = await spotifyService.connect();
      await Linking.openURL(authorization_url);
    } catch (error) {
      showAlert('Error', 'Failed to connect to Spotify');
    }
  };

  const handleDisconnectSpotify = async () => {
    showAlert(
      'Disconnect Spotify',
      'Are you sure you want to disconnect your Spotify account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            try {
              await spotifyService.disconnect();
              setIsSpotifyConnected(false);
              setMusicProfile(null);
              showAlert('Success', 'Spotify account disconnected');
            } catch (error) {
              showAlert('Error', 'Failed to disconnect Spotify');
            }
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    showAlert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            try {
              await logout();
            } catch (error) {
              console.error('Logout error:', error);
            }
          },
        },
      ]
    );
  };

  const formatJoinDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const renderTopArtistItem = (artist: TopArtist, index: number) => (
    <View key={artist.id} style={styles.topArtistItem}>
      {artist.image_url ? (
        <Image source={{ uri: artist.image_url }} style={styles.artistImage} />
      ) : (
        <View style={[styles.artistImage, styles.artistPlaceholder]}>
          <MaterialCommunityIcons name="account-music" size={24} color={Colors.textSecondary} />
        </View>
      )}
      <Text style={styles.artistName} numberOfLines={1}>{artist.name}</Text>
      <Text style={styles.artistRank}>#{index + 1}</Text>
    </View>
  );

  const renderInfoRow = (icon: string, label: string, value: string) => (
    <View style={styles.infoRow}>
      <MaterialCommunityIcons name={icon as any} size={20} color={Colors.primary} />
      <View style={styles.infoTextContainer}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <MaterialCommunityIcons name="arrow-left" size={28} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>P R O F I L E</Text>
          <View style={styles.headerPlaceholder} />
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {/* Profile Header */}
          <View style={styles.profileHeader}>
            <View style={styles.avatarContainer}>
              <View style={styles.avatar}>
                <MaterialCommunityIcons name="account" size={60} color={Colors.primary} />
              </View>
              {isSpotifyConnected && (
                <View style={styles.spotifyBadge}>
                  <MaterialCommunityIcons name="spotify" size={16} color="#1DB954" />
                </View>
              )}
            </View>
            <Text style={styles.profileName}>{user?.username || 'User'}</Text>
            <Text style={styles.profileEmail}>{user?.email}</Text>
          </View>

          {/* Account Information */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Account Information</Text>
            <View style={styles.sectionContent}>
              {renderInfoRow('email', 'Email', user?.email || 'Not set')}
              {renderInfoRow('account', 'Username', user?.username || 'Not set')}
              {user?.created_at && renderInfoRow('calendar', 'Member Since', formatJoinDate(user.created_at))}
            </View>
          </View>

          {/* Spotify Connection */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Spotify Connection</Text>
            <View style={styles.sectionContent}>
              {isSpotifyConnected ? (
                <>
                  <View style={styles.spotifyConnectedRow}>
                    <MaterialCommunityIcons name="spotify" size={24} color="#1DB954" />
                    <Text style={styles.spotifyConnectedText}>Connected</Text>
                    {user?.spotify_user_id && (
                      <Text style={styles.spotifyUserId}>@{user.spotify_user_id}</Text>
                    )}
                  </View>
                  <TouchableOpacity 
                    style={styles.disconnectButton}
                    onPress={handleDisconnectSpotify}
                  >
                    <Text style={styles.disconnectButtonText}>Disconnect</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity 
                  style={styles.connectSpotifyButton}
                  onPress={handleConnectSpotify}
                >
                  <MaterialCommunityIcons name="spotify" size={24} color="#1DB954" />
                  <Text style={styles.connectSpotifyText}>Connect Spotify</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Top Artists - Only show if connected and has data */}
          {isSpotifyConnected && musicProfile && musicProfile.top_artists.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your Top Artists</Text>
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false}
                style={styles.topArtistsScroll}
                contentContainerStyle={styles.topArtistsContent}
              >
                {musicProfile.top_artists.slice(0, 6).map((artist, index) => 
                  renderTopArtistItem(artist, index)
                )}
              </ScrollView>
            </View>
          )}

          {/* Top Genres */}
          {isSpotifyConnected && musicProfile && musicProfile.top_genres.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your Top Genres</Text>
              <View style={styles.genresContainer}>
                {musicProfile.top_genres.slice(0, 8).map((genre, index) => (
                  <View key={index} style={styles.genreTag}>
                    <Text style={styles.genreText}>{genre}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Logout Button */}
          <View style={styles.section}>
            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
              <MaterialCommunityIcons name="logout" size={24} color="#FF4D4D" />
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>

          {/* Spacer at bottom */}
          <View style={{ height: 40 }} />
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  loadingText: {
    color: Colors.textSecondary,
    marginTop: 12,
    fontSize: 16,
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
    fontSize: 14,
    fontWeight: '300',
    color: Colors.text,
    letterSpacing: 6,
  },
  headerPlaceholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 24,
  },
  profileHeader: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: Colors.primary,
  },
  spotifyBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#1DB954',
  },
  profileName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.text,
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  section: {
    marginTop: 24,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: Colors.textSecondary,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  sectionContent: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  infoTextContainer: {
    marginLeft: 16,
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 15,
    color: Colors.text,
    fontWeight: '500',
  },
  spotifyConnectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  spotifyConnectedText: {
    fontSize: 16,
    color: '#1DB954',
    fontWeight: '600',
    marginLeft: 12,
  },
  spotifyUserId: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginLeft: 8,
  },
  disconnectButton: {
    marginTop: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,77,77,0.3)',
    borderRadius: 8,
    backgroundColor: 'rgba(255,77,77,0.1)',
  },
  disconnectButtonText: {
    color: '#FF4D4D',
    fontSize: 14,
    fontWeight: '500',
  },
  connectSpotifyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: 'rgba(29,185,84,0.1)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(29,185,84,0.3)',
  },
  connectSpotifyText: {
    color: '#1DB954',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 12,
  },
  topArtistsScroll: {
    marginTop: 4,
  },
  topArtistsContent: {
    paddingRight: 16,
  },
  topArtistItem: {
    alignItems: 'center',
    marginRight: 16,
    width: 80,
  },
  artistImage: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.surfaceLight,
  },
  artistPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  artistName: {
    fontSize: 12,
    color: Colors.text,
    marginTop: 8,
    textAlign: 'center',
  },
  artistRank: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  genresContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreTag: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  genreText: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    backgroundColor: 'rgba(255, 77, 77, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 77, 77, 0.3)',
  },
  logoutButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FF4D4D',
    marginLeft: 8,
  },
});
