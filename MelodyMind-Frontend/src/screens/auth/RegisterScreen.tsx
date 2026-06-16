import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  StatusBar,
  ActivityIndicator,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/api';
import { startSpotifyAuth, isSpotifyAuthConfigured } from '../../services/spotifyAuthService';
import { showAlert } from '../../components/CustomAlert';

interface RegisterScreenProps {
  navigation: any;
}

export default function RegisterScreen({ navigation }: RegisterScreenProps) {
  const { register, spotifyLogin } = useAuth();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSpotifyLoading, setIsSpotifyLoading] = useState(false);

  // Password validation function matching backend requirements
  const validatePassword = (password: string): string | null => {
    if (password.length < 8) {
      return 'Password must be at least 8 characters long';
    }
    if (!/[A-Z]/.test(password)) {
      return 'Password must contain at least one uppercase letter';
    }
    if (!/[a-z]/.test(password)) {
      return 'Password must contain at least one lowercase letter';
    }
    if (!/[0-9]/.test(password)) {
      return 'Password must contain at least one digit';
    }
    return null;
  };

  // Validate form before Spotify OAuth
  const validateForm = (): boolean => {
    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      showAlert('Error', 'Please fill in all fields');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      showAlert('Error', 'Please enter a valid email address');
      return false;
    }

    if (username.length < 3) {
      showAlert('Error', 'Username must be at least 3 characters long');
      return false;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      showAlert('Error', passwordError);
      return false;
    }

    if (password !== confirmPassword) {
      showAlert('Error', 'Passwords do not match');
      return false;
    }

    return true;
  };

  // Handle registration with Spotify OAuth (required)
  const handleRegisterWithSpotify = async () => {
    // First validate the form
    if (!validateForm()) {
      return;
    }

    if (!isSpotifyAuthConfigured()) {
      showAlert('Error', 'Spotify authentication is not configured');
      return;
    }

    setIsSpotifyLoading(true);

    try {
      // First register the user with email/password
      await register({ email, username, password });
      
      // Then immediately connect Spotify
      const spotifyResult = await startSpotifyAuth();
      
      if (spotifyResult) {
        await spotifyLogin({ code: spotifyResult.code, redirect_uri: spotifyResult.redirectUri });
        // Navigation happens automatically via AuthContext
      } else {
        // User cancelled Spotify - still registered but not connected
        showAlert(
          'Spotify Not Connected',
          'Your account was created but Spotify was not connected. You can connect it later from the chat screen.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      const apiError = error as ApiError;
      
      if (apiError.detail?.includes('email')) {
        showAlert('Registration Failed', 'This email is already registered');
      } else if (apiError.detail?.includes('username')) {
        showAlert('Registration Failed', 'This username is already taken');
      } else if (apiError.status === 0 || !apiError.status) {
        showAlert('Network Error', 'Please check your internet connection');
      } else {
        showAlert('Error', apiError.detail || 'Registration failed. Please try again.');
      }
    } finally {
      setIsSpotifyLoading(false);
    }
  };

  // Alternative: Register with just Spotify (creates account from Spotify profile)
  const handleSpotifyOnlyRegister = async () => {
    if (!isSpotifyAuthConfigured()) {
      showAlert('Error', 'Spotify authentication is not configured');
      return;
    }

    setIsSpotifyLoading(true);

    try {
      const spotifyResult = await startSpotifyAuth();
      
      if (spotifyResult) {
        await spotifyLogin({ code: spotifyResult.code, redirect_uri: spotifyResult.redirectUri });
        // Navigation happens automatically via AuthContext
      }
    } catch (error) {
      const apiError = error as ApiError;
      showAlert('Spotify Sign-Up Failed', apiError.detail || 'Failed to authenticate with Spotify');
    } finally {
      setIsSpotifyLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.header}>
          <View style={styles.brandLogoWrap}>
            <Image source={require('../../../assets/logo.png')} style={styles.brandLogo} resizeMode="contain" />
          </View>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>MELODYMIND</Text>
          <Text style={styles.subtitle}>Create your account</Text>
        </View>

        <View style={styles.form}>
          {/* Username Input */}
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons
              name="account"
              size={20}
              color={Colors.textSecondary}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Username"
              placeholderTextColor={Colors.textSecondary}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
            />
          </View>

          {/* Email Input */}
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons
              name="email"
              size={20}
              color={Colors.textSecondary}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={Colors.textSecondary}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              editable={!isLoading}
            />
          </View>

          {/* Password Input */}
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons
              name="lock"
              size={20}
              color={Colors.textSecondary}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={Colors.textSecondary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              editable={!isLoading}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeIcon}
            >
              <MaterialCommunityIcons
                name={showPassword ? 'eye-off' : 'eye'}
                size={20}
                color={Colors.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {/* Confirm Password Input */}
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons
              name="lock-check"
              size={20}
              color={Colors.textSecondary}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Confirm Password"
              placeholderTextColor={Colors.textSecondary}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              editable={!isLoading}
            />
            <TouchableOpacity
              onPress={() => setShowConfirmPassword(!showConfirmPassword)}
              style={styles.eyeIcon}
            >
              <MaterialCommunityIcons
                name={showConfirmPassword ? 'eye-off' : 'eye'}
                size={20}
                color={Colors.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {/* Register with Spotify Button (Primary) */}
          <TouchableOpacity 
            style={[styles.spotifyButton, (isLoading || isSpotifyLoading) && styles.buttonDisabled]} 
            onPress={handleRegisterWithSpotify}
            disabled={isLoading || isSpotifyLoading}
          >
            {isSpotifyLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialCommunityIcons name="spotify" size={24} color="#FFFFFF" />
                <Text style={styles.spotifyButtonText}>Register & Connect Spotify</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Quick Spotify Sign Up */}
          <TouchableOpacity 
            style={[styles.spotifyOutlineButton, (isLoading || isSpotifyLoading) && styles.buttonDisabled]} 
            onPress={handleSpotifyOnlyRegister}
            disabled={isLoading || isSpotifyLoading}
          >
            <MaterialCommunityIcons name="spotify" size={24} color="#1DB954" />
            <Text style={styles.spotifyOutlineButtonText}>Quick Sign Up with Spotify</Text>
          </TouchableOpacity>

          {/* Login Link */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.footerLink}>Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const { height, width } = Dimensions.get('window');
const isSmallDevice = height < 700;
const scale = width / 375;
const statusBarHeight = Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingTop: Platform.OS === 'android' ? statusBarHeight : 0,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: height * 0.028,
    marginTop: height * 0.01,
  },
  brandLogoWrap: {
    width: isSmallDevice ? 80 : 96,
    height: isSmallDevice ? 80 : 96,
    borderRadius: 48,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  brandLogo: {
    width: isSmallDevice ? 136 : 156,
    height: isSmallDevice ? 136 : 156,
  },
  title: {
    fontSize: 22,
    fontWeight: '300',
    color: Colors.text,
    marginTop: 10,
    letterSpacing: 8,
  },
  subtitle: {
    fontSize: Math.min(14 * scale, 14),
    fontWeight: '300',
    color: Colors.textSecondary,
    marginTop: 8,
    letterSpacing: 2,
  },
  form: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 18,
    padding: 18,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    height: Math.max(height * 0.06, 48),
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: Colors.text,
    fontSize: Math.min(16 * scale, 16),
  },
  eyeIcon: {
    marginLeft: 8,
  },
  spotifyButton: {
    flexDirection: 'row',
    backgroundColor: '#1DB954',
    borderRadius: 14,
    height: Math.max(height * 0.06, 48),
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  spotifyButtonText: {
    color: '#FFFFFF',
    fontSize: Math.min(14 * scale, 14),
    fontWeight: '600',
    marginLeft: 12,
    letterSpacing: 1,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    color: Colors.textSecondary,
    marginHorizontal: 16,
    fontSize: Math.min(12 * scale, 12),
  },
  spotifyOutlineButton: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    borderRadius: 14,
    height: Math.max(height * 0.06, 48),
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1DB954',
  },
  spotifyOutlineButtonText: {
    color: '#1DB954',
    fontSize: Math.min(14 * scale, 14),
    fontWeight: '600',
    marginLeft: 12,
    letterSpacing: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  footerText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  footerLink: {
    color: Colors.primary,
    fontSize: 14,
    fontWeight: 'bold',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
