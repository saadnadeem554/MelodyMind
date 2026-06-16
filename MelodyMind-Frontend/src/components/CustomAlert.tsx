/**
 * CustomAlert - Dark themed alert modal to replace native Alert.alert
 * 
 * Usage:
 * 1. Import the component and alertRef:
 *    import CustomAlert, { alertRef } from '../components/CustomAlert';
 * 
 * 2. Add <CustomAlert /> somewhere in your component tree (once, at root level)
 * 
 * 3. Instead of Alert.alert(...), use:
 *    alertRef.current?.show('Title', 'Message', [buttons]);
 */

import React, { useState, useRef, useImperativeHandle, forwardRef, createRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  TouchableWithoutFeedback,
} from 'react-native';
import { Colors } from '../constants/colors';

const { width } = Dimensions.get('window');

export interface AlertButton {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export interface CustomAlertRef {
  show: (title: string, message?: string, buttons?: AlertButton[]) => void;
  hide: () => void;
}

// Global ref for easy access from anywhere
export const alertRef = createRef<CustomAlertRef>();

interface CustomAlertProps {
  // Optional props for customization
}

const CustomAlertComponent = forwardRef<CustomAlertRef, CustomAlertProps>((props, ref) => {
  const [visible, setVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [buttons, setButtons] = useState<AlertButton[]>([{ text: 'OK' }]);
  
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  const show = (
    alertTitle: string, 
    alertMessage?: string, 
    alertButtons?: AlertButton[]
  ) => {
    setTitle(alertTitle);
    setMessage(alertMessage);
    setButtons(alertButtons || [{ text: 'OK' }]);
    setVisible(true);
    
    // Animate in
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 100,
        friction: 10,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const hide = () => {
    // Animate out
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
    });
  };

  useImperativeHandle(ref, () => ({
    show,
    hide,
  }));

  const handleButtonPress = (button: AlertButton) => {
    hide();
    // Delay the callback slightly to allow animation to complete
    setTimeout(() => {
      button.onPress?.();
    }, 100);
  };

  const getButtonStyle = (style?: AlertButton['style']) => {
    switch (style) {
      case 'destructive':
        return styles.destructiveButtonText;
      case 'cancel':
        return styles.cancelButtonText;
      default:
        return styles.defaultButtonText;
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={hide}
    >
      <TouchableWithoutFeedback onPress={hide}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <Animated.View 
              style={[
                styles.alertContainer,
                {
                  transform: [{ scale: scaleAnim }],
                  opacity: opacityAnim,
                },
              ]}
            >
              {/* Title */}
              <Text style={styles.title}>{title}</Text>
              
              {/* Message */}
              {message && (
                <Text style={styles.message}>{message}</Text>
              )}
              
              {/* Buttons */}
              <View style={[
                styles.buttonContainer,
                buttons.length > 2 && styles.buttonContainerVertical,
              ]}>
                {buttons.map((button, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.button,
                      buttons.length <= 2 && styles.buttonHorizontal,
                      buttons.length > 2 && styles.buttonVertical,
                      index > 0 && buttons.length <= 2 && styles.buttonBorderLeft,
                      index > 0 && buttons.length > 2 && styles.buttonBorderTop,
                    ]}
                    onPress={() => handleButtonPress(button)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.buttonText, getButtonStyle(button.style)]}>
                      {button.text}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
});

// Create a wrapper component that uses the global ref
export default function CustomAlert(props: CustomAlertProps) {
  return <CustomAlertComponent ref={alertRef} {...props} />;
}

// Helper function to show alert without needing a ref
export const showAlert = (
  title: string, 
  message?: string, 
  buttons?: AlertButton[]
) => {
  alertRef.current?.show(title, message, buttons);
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertContainer: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    width: width * 0.8,
    maxWidth: 320,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.text,
    textAlign: 'center',
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  message: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    lineHeight: 20,
  },
  buttonContainer: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  buttonContainerVertical: {
    flexDirection: 'column',
  },
  button: {
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonHorizontal: {
    flex: 1,
  },
  buttonVertical: {
    width: '100%',
  },
  buttonBorderLeft: {
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  buttonBorderTop: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '500',
  },
  defaultButtonText: {
    color: Colors.primary,
  },
  cancelButtonText: {
    color: Colors.textSecondary,
  },
  destructiveButtonText: {
    color: '#FF453A',
  },
});
