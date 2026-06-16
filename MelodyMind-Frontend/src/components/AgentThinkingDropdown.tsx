/**
 * AgentThinkingDropdown - Shows agent's current action with fading animation
 * Similar to OpenAI/DeepSeek thinking indicator
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export interface ThinkingStep {
  id: string;
  text: string;
  timestamp: number;
}

interface AgentThinkingDropdownProps {
  steps: ThinkingStep[];
  isThinking: boolean;
  onClose?: () => void;
  /** Set to true for full-width display (no horizontal margins) */
  fullWidth?: boolean;
  /** Custom container style override */
  containerStyle?: object;
}

// Individual step with fade animation
const FadingStep: React.FC<{ step: ThinkingStep; isCurrent: boolean }> = ({ step, isCurrent }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    // Fade in
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();

    // Fade out after 2 seconds if not current
    if (!isCurrent) {
      const timer = setTimeout(() => {
        Animated.timing(fadeAnim, {
          toValue: 0.3,
          duration: 500,
          useNativeDriver: true,
        }).start();
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [isCurrent]);

  return (
    <Animated.View
      style={[
        styles.stepContainer,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.stepDot} />
      <Text style={[styles.stepText, isCurrent && styles.currentStepText]}>
        {step.text}
      </Text>
    </Animated.View>
  );
};

export default function AgentThinkingDropdown({
  steps,
  isThinking,
  onClose,
  fullWidth = false,
  containerStyle,
}: AgentThinkingDropdownProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Get the latest step for the header
  const currentStep = steps[steps.length - 1];

  // Pulse animation for thinking indicator
  useEffect(() => {
    if (isThinking) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isThinking]);

  // Rotate arrow on expand/collapse
  useEffect(() => {
    Animated.timing(rotateAnim, {
      toValue: isExpanded ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [isExpanded]);

  const handleToggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsExpanded(!isExpanded);
  };

  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  if (!isThinking && steps.length === 0) {
    return null;
  }

  return (
    <View style={[
      styles.container, 
      fullWidth && styles.containerFullWidth,
      containerStyle,
    ]}>
      {/* Header - always visible */}
      <TouchableOpacity
        style={styles.header}
        onPress={handleToggle}
        activeOpacity={0.7}
      >
        <View style={styles.headerLeft}>
          <Animated.View
            style={[
              styles.thinkingDot,
              isThinking && { transform: [{ scale: pulseAnim }] },
            ]}
          />
          <Text style={styles.headerText} numberOfLines={1}>
            {isThinking
              ? currentStep?.text || 'Thinking...'
              : 'Completed'}
          </Text>
        </View>
        <Animated.View style={{ transform: [{ rotate: rotation }] }}>
          <MaterialCommunityIcons
            name="chevron-down"
            size={20}
            color={Colors.textSecondary}
          />
        </Animated.View>
      </TouchableOpacity>

      {/* Expanded content - shows all steps */}
      {isExpanded && (
        <View style={styles.stepsContainer}>
          {steps.map((step, index) => (
            <FadingStep
              key={step.id}
              step={step}
              isCurrent={index === steps.length - 1 && isThinking}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    marginHorizontal: 12,
    marginVertical: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    alignSelf: 'stretch', // Stretch to parent width
  },
  containerFullWidth: {
    marginHorizontal: 0,
    width: '100%', // Ensure full width in centered parent containers
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  thinkingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
    marginRight: 10,
  },
  headerText: {
    fontSize: 14,
    color: Colors.text,
    flex: 1,
  },
  stepsContainer: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 8,
  },
  stepContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.textSecondary,
    marginTop: 6,
    marginRight: 10,
  },
  stepText: {
    fontSize: 13,
    color: Colors.textSecondary,
    flex: 1,
    lineHeight: 18,
  },
  currentStepText: {
    color: Colors.text,
    fontWeight: '500',
  },
});
