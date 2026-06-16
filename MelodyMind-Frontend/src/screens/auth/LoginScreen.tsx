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

interface LoginScreenProps {
  navigation: any;
}

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const { login, spotifyLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSpotifyLoading, setIsSpotifyLoading] = useState(false);

  const handleSpotifyLogin = async () => {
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
      showAlert('Spotify Login Failed', apiError.detail || 'Failed to authenticate with Spotify');
    } finally {
      setIsSpotifyLoading(false);
    }
  };

  const handleLogin = async () => {
    // Validation
    if (!email.trim() || !password) {
      showAlert('Error', 'Please fill in all fields');
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      showAlert('Error', 'Please enter a valid email address');
      return;
    }

    setIsLoading(true);

    try {
      await login({ email, password });
      // Navigation happens automatically via AuthContext
    } catch (error) {
      const apiError = error as ApiError;
      
      if (apiError.status === 401) {
        showAlert('Login Failed', 'Invalid email or password');
      } else if (apiError.status === 0 || !apiError.status) {
        showAlert('Network Error', 'Please check your internet connection');
      } else {
        showAlert('Error', apiError.detail || 'An error occurred during login');
      }
    } finally {
      setIsLoading(false);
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
          <Text style={styles.subtitle}>Welcome back</Text>
        </View>

        <View style={styles.form}>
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

          {/* Login Button */}
          <TouchableOpacity 
            style={[styles.loginButton, (isLoading || isSpotifyLoading) && styles.buttonDisabled]} 
            onPress={handleLogin}
            disabled={isLoading || isSpotifyLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={Colors.background} />
            ) : (
              <Text style={styles.loginButtonText}>Login</Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Spotify Login Button */}
          <TouchableOpacity 
            style={[styles.spotifyButton, (isLoading || isSpotifyLoading) && styles.buttonDisabled]} 
            onPress={handleSpotifyLogin}
            disabled={isLoading || isSpotifyLoading}
          >
            {isSpotifyLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialCommunityIcons name="spotify" size={24} color="#FFFFFF" />
                <Text style={styles.spotifyButtonText}>Continue with Spotify</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Register Link */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.footerLink}>Register</Text>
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
    paddingTop: 24,
    paddingBottom: 28,
  },
  header: {
    alignItems: 'center',
    marginBottom: height * 0.04,
    marginTop: height * 0.02,
  },
  brandLogoWrap: {
    width: isSmallDevice ? 86 : 104,
    height: isSmallDevice ? 86 : 104,
    borderRadius: 52,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  brandLogo: {
    width: isSmallDevice ? 136 : 156,
    height: isSmallDevice ? 136 : 156,
  },
  title: {
    fontSize: 24,
    fontWeight: '300',
    color: Colors.text,
    marginTop: 12,
    letterSpacing: 8,
  },
  subtitle: {
    fontSize: Math.min(16 * scale, 16),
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
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    height: Math.max(height * 0.065, 48),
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
    padding: 8,
  },
  loginButton: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    height: Math.max(height * 0.065, 48),
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  loginButtonText: {
    color: Colors.background,
    fontSize: Math.min(14 * scale, 14),
    fontWeight: '600',
    letterSpacing: 2,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    color: Colors.textSecondary,
    marginHorizontal: 16,
    fontSize: Math.min(14 * scale, 14),
  },
  spotifyButton: {
    flexDirection: 'row',
    backgroundColor: '#1DB954',
    borderRadius: 14,
    height: Math.max(height * 0.065, 48),
    justifyContent: 'center',
    alignItems: 'center',
  },
  spotifyButtonText: {
    color: '#FFFFFF',
    fontSize: Math.min(14 * scale, 14),
    fontWeight: '600',
    marginLeft: 12,
    letterSpacing: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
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
