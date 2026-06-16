import React, { useState, useEffect, useCallback } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, Platform, AppState, AppStateStatus } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';

// Contexts
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { ChatProvider } from './src/contexts/ChatContext';

// Components
import CustomAlert from './src/components/CustomAlert';

// Screens
import RegisterScreen from './src/screens/auth/RegisterScreen';
import LoginScreen from './src/screens/auth/LoginScreen';
import ChatInterface from './src/screens/main/ChatInterface';
import TalkToDJScreen from './src/screens/main/TalkToDJScreen';
import ProfileScreen from './src/screens/main/ProfileScreen';
import StemSeparationScreen from './src/screens/main/StemSeparationScreen';
import SplashScreen from './src/components/SplashScreen';

// Types
import { RootStackParamList } from './src/types/navigation';
import { Colors } from './src/constants/colors';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Navigation component that handles auth-based routing
 * Shows different screens based on authentication state
 */
function Navigation() {
  const { isAuthenticated, isLoading } = useAuth();

  // Show loading indicator while checking auth state
  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      {isAuthenticated ? (
        // Authenticated routes
        <>
          <Stack.Screen name="ChatInterface" component={ChatInterface} />
          <Stack.Screen name="TalkToDJ" component={TalkToDJScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="StemSeparation" component={StemSeparationScreen} />
        </>
      ) : (
        // Unauthenticated routes
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  // Function to hide navigation bar
  const hideNavigationBar = useCallback(async () => {
    if (Platform.OS === 'android') {
      try {
        // Hide the navigation bar first
        await NavigationBar.setVisibilityAsync('hidden');
        // Make it overlay when user swipes
        await NavigationBar.setBehaviorAsync('inset-swipe');
        // Transparent background
        await NavigationBar.setBackgroundColorAsync('transparent');
        // Absolute positioning
        await NavigationBar.setPositionAsync('absolute');
      } catch (e) {
        // Silently ignore if not supported (Expo Go may have limitations)
        console.log('NavigationBar API not fully supported');
      }
    }
  }, []);

  // Hide Android navigation bar for fullscreen immersive experience
  useEffect(() => {
    // Initial hide
    hideNavigationBar();

    // Re-hide when app comes back to foreground (user might have swiped to show it)
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        // Small delay to ensure the app is fully in foreground
        setTimeout(hideNavigationBar, 100);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [hideNavigationBar]);

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  return (
    <AuthProvider>
      <ChatProvider>
        <NavigationContainer>
          <StatusBar style="light" translucent backgroundColor="transparent" />
          <Navigation />
          <CustomAlert />
        </NavigationContainer>
      </ChatProvider>
    </AuthProvider>
  );
}
