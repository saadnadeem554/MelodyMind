# MelodyMind - AI-Powered Music Companion

An AI-powered mobile music application built with React Native, Expo, and TypeScript.

## 🎵 Features

### Authentication
- **Register Screen**: User registration with email, password validation
- **Login Screen**: User authentication
- **Google Sign-In**: Social authentication option (UI ready)

### Module 1: Intelligent Playlist Chat
- Conversational interface for creating playlists
- Text, voice, and image input support
- Side drawer with chat history
- AI-generated playlists with mock data
- Modern chat UI with message bubbles

### Module 2: Talk to Your DJ
- Real-time voice interaction
- Animated blob visualization
- Hands-free music control
- State-based animations (idle, listening, processing, responding)

## 🚀 Getting Started

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn
- Expo CLI: `npm install -g expo-cli`
- Expo Go app on your mobile device (for testing)

### Installation

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm start
```

3. Run on your device:
- Scan the QR code with Expo Go (Android) or Camera app (iOS)
- Or press `a` for Android emulator
- Or press `i` for iOS simulator

## 📁 Project Structure

```
MelodyMind-Frontend/
├── src/
│   ├── screens/
│   │   ├── auth/
│   │   │   ├── LoginScreen.tsx
│   │   │   └── RegisterScreen.tsx
│   │   └── main/
│   │       ├── ChatInterface.tsx
│   │       └── TalkToDJScreen.tsx
│   ├── types/
│   │   └── navigation.ts
│   ├── constants/
│   │   └── colors.ts
│   └── data/
│       └── mockData.ts
├── App.tsx
├── package.json
└── tsconfig.json
```

## 🎨 Design

- **Theme**: Dark mode with Spotify-inspired aesthetics
- **Colors**: 
  - Primary: #1DB954 (Spotify Green)
  - Background: #121212
  - Surface: #1E1E1E
- **Icons**: Expo Vector Icons (MaterialCommunityIcons)

## 🔧 Technical Stack

- **Framework**: React Native with Expo
- **Language**: TypeScript
- **Navigation**: React Navigation (Native Stack)
- **Styling**: StyleSheet API
- **Icons**: @expo/vector-icons
- **Animations**: React Native Animated API

## 📱 Screens

### 1. RegisterScreen (`src/screens/auth/RegisterScreen.tsx`)
- Username, email, password inputs
- Password matching validation
- Google sign-in option
- Navigation to login

### 2. LoginScreen (`src/screens/auth/LoginScreen.tsx`)
- Username and password inputs
- Form validation
- Navigation to main app

### 3. ChatInterface (`src/screens/main/ChatInterface.tsx`)
- Drawer navigation with chat history
- Text input with send button
- Voice input button (mic icon)
- Image upload button
- AI-generated playlist cards
- Scrollable message history

### 4. TalkToDJScreen (`src/screens/main/TalkToDJScreen.tsx`)
- Animated blob visualization
- Real-time state updates
- Voice command simulation
- Pulsing animations
- Status messages

## 🧪 Mock Data & Console Logs

All interactions are logged to the console:
- User registration data
- Login attempts
- Chat messages
- Voice commands
- AI responses

Check the console to see all mock backend interactions.

## 🎯 Future Enhancements

- Backend integration (authentication, music API)
- Real voice recognition
- Image analysis for scene understanding
- Music playback functionality
- User preferences and settings
- Playlist sharing
- Social features

## 📝 Notes

- No backend is currently connected
- All data is mocked
- Voice and image features are UI-only
- Check console.log for all actions

## 🤝 Development

Built as a Final Year Project (FYP) by [Your Name].

## 📄 License

This project is for educational purposes.
