import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated, Dimensions } from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';

const { width, height } = Dimensions.get('window');

interface SplashScreenProps {
  onFinish: () => void;
}

export default function SplashScreenWithVideo({ onFinish }: SplashScreenProps) {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const videoRef = useRef<Video>(null);
  const [hasFinished, setHasFinished] = useState(false);

  useEffect(() => {
    // Start playing the video
    playVideo();

    // Auto-finish after 3 seconds (backup)
    const timer = setTimeout(() => {
      if (!hasFinished) {
        handleFinish();
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  const playVideo = async () => {
    try {
      if (videoRef.current) {
        await videoRef.current.playAsync();
      }
    } catch (error) {
      console.log('Error playing video:', error);
    }
  };

  const handleFinish = () => {
    if (hasFinished) return;
    setHasFinished(true);

    // Fade out animation
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 500,
      useNativeDriver: true,
    }).start(() => {
      onFinish();
    });
  };

  const handlePlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (status.isLoaded && status.didJustFinish) {
      handleFinish();
    }
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <Video
        ref={videoRef}
        source={require('../../assets/splash-animation.mp4')}
        style={styles.video}
        resizeMode={ResizeMode.COVER}
        shouldPlay={true}
        isLooping={false}
        isMuted={false}
        volume={0.5}
        onPlaybackStatusUpdate={handlePlaybackStatusUpdate}
        useNativeControls={false}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
    justifyContent: 'center',
    alignItems: 'center',
  },
  video: {
    width,
    height,
  },
});
