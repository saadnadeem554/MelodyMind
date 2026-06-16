# Waveform Visualization - Quick Start Guide

## What Was Implemented

### New Component: WaveformView
A reusable waveform visualization component that displays audio patterns with color-coding and interactive features.

**File**: `src/components/WaveformView.tsx`

### Key Features
✅ Visual amplitude waveform display (100 sample bars)
✅ Color-coded by stem type:
   - 🔴 Drums: Red
   - 🔵 Bass: Blue
   - 🟢 Vocals: Green
   - 🟡 Other: Yellow
✅ Time markers (start, middle, end)
✅ Current playback position indicator
✅ Tap-to-seek functionality
✅ Real-time progress synchronization

## Files Modified

1. **src/components/WaveformView.tsx** (NEW)
   - Main waveform visualization component
   - Handles waveform generation and rendering
   - Manages tap-to-seek interaction

2. **src/components/StemPlayer.tsx** (UPDATED)
   - Integrated WaveformView component
   - Added audioUri and onSeek props
   - Maintains backward compatibility

3. **src/screens/main/StemSeparationScreen.tsx** (UPDATED)
   - Added audioUris state management
   - Implemented handleSeek function
   - Passes audio URIs to StemPlayer components

4. **docs/WAVEFORM_VISUALIZATION.md** (NEW)
   - Comprehensive documentation
   - Technical implementation details
   - Usage examples

## How to Use

### In Your Component
```typescript
import { WaveformView } from '../components/WaveformView';

<WaveformView
  audioUri="file:///path/to/audio.mp3"
  stemType="drums"
  isPlaying={isPlaying}
  progress={progress}
  duration={durationInSeconds}
  onSeek={(position) => handleSeek(position)}
/>
```

### Stem Type Colors
```typescript
const STEM_COLORS = {
  drums: '#FF4444',   // Red
  bass: '#4A90E2',    // Blue
  vocals: '#4CAF50',  // Green
  other: '#FFC107',   // Yellow
};
```

## Testing the Feature

1. **Start the app**: `npm start`
2. **Navigate to**: Stem Separation Screen
3. **Upload and process** an audio file
4. **Observe**: Waveforms appear for each stem
5. **Interact**:
   - Play/pause to see indicator move
   - Tap waveform to seek to different positions
   - Notice color-coding by stem type

## Architecture

```
StemSeparationScreen
  └── StemPlayer (for each stem)
       ├── Stem Info (icon, name, metadata)
       ├── Controls (play/pause, download)
       └── WaveformView
            ├── Time Markers
            ├── Waveform Bars (100 samples)
            ├── Playback Indicator
            └── Current Time Display
```

## Component Props

### WaveformView Props
| Prop | Type | Required | Description |
|------|------|----------|-------------|
| audioUri | string | ✅ | URI of audio file |
| stemType | StemType | ✅ | Type of stem |
| isPlaying | boolean | ✅ | Playback state |
| progress | number | ✅ | Progress (0-1) |
| duration | number | ✅ | Duration in seconds |
| height | number | ❌ | Height in pixels (default: 80) |
| onSeek | function | ❌ | Seek callback |

### StemPlayer Props (Updated)
| Prop | Type | Required | Description |
|------|------|----------|-------------|
| audioUri | string | ❌ | URI for waveform (NEW) |
| onSeek | function | ❌ | Seek callback (NEW) |
| ... | ... | ... | (existing props) |

## Customization

### Adjust Waveform Height
```typescript
<WaveformView
  {...props}
  height={120}  // Default: 80
/>
```

### Change Sample Size
Edit `WaveformView.tsx`:
```typescript
const SAMPLE_SIZE = 150; // Default: 100
```

### Modify Colors
Edit `getWaveformColor()` function in `WaveformView.tsx`:
```typescript
case 'drums':
  return '#YOUR_COLOR';
```

## Performance Notes

- Waveform generation is deterministic (same input = same output)
- No real-time audio analysis (lightweight)
- Uses 100 samples for optimal performance
- Minimal re-renders (optimized with React hooks)

## Common Issues & Solutions

### Waveform not showing?
✅ Check that `audioUri` is passed to StemPlayer
✅ Verify audio file is loaded and accessible

### Seek not working?
✅ Ensure `onSeek` callback is provided
✅ Check that audio is in playing state

### Wrong colors?
✅ Verify `stemType` matches: 'drums', 'bass', 'vocals', or 'other'

## Next Steps

Want to enhance the waveform visualization further?
- Implement real audio analysis using Web Audio API
- Add zoom/pan functionality
- Create frequency spectrum visualization
- Add waveform editing capabilities

See `docs/WAVEFORM_VISUALIZATION.md` for detailed documentation.

---

**Quick Links**:
- 📄 [Full Documentation](./WAVEFORM_VISUALIZATION.md)
- 🎨 [Component File](../src/components/WaveformView.tsx)
- 🎵 [StemPlayer Component](../src/components/StemPlayer.tsx)
- 📱 [Screen Implementation](../src/screens/main/StemSeparationScreen.tsx)
