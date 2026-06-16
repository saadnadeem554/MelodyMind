export interface Song {
  id: string;
  title: string;
  artist: string;
}

export interface Playlist {
  id: string;
  title: string;
  songs: Song[];
}

export interface Message {
  id: string;
  type: 'user' | 'ai';
  content: string;
  imageUri?: string;
  audioUri?: string;
  pending?: boolean;
  playlist?: Playlist;
  timestamp: Date;
}

export interface Chat {
  id: string;
  title: string;
  lastMessage: string;
  timestamp: Date;
}

export const mockChats: Chat[] = [
  {
    id: '1',
    title: 'Gym Hype',
    lastMessage: 'Created a high-energy workout playlist',
    timestamp: new Date('2025-11-29T14:30:00'),
  },
  {
    id: '2',
    title: 'Study Lo-Fi',
    lastMessage: 'Perfect chill beats for studying',
    timestamp: new Date('2025-11-28T10:15:00'),
  },
  {
    id: '3',
    title: 'Morning Vibes',
    lastMessage: 'Uplifting songs to start your day',
    timestamp: new Date('2025-11-27T08:00:00'),
  },
  {
    id: '4',
    title: 'Late Night Drive',
    lastMessage: 'Smooth tracks for evening cruising',
    timestamp: new Date('2025-11-26T22:45:00'),
  },
];

export const generateMockPlaylist = (prompt: string): Playlist => {
  const playlists: { [key: string]: Playlist } = {
    workout: {
      id: 'pl-1',
      title: 'High Energy Workout',
      songs: [
        { id: 's1', title: 'Eye of the Tiger', artist: 'Survivor' },
        { id: 's2', title: 'Lose Yourself', artist: 'Eminem' },
        { id: 's3', title: 'Stronger', artist: 'Kanye West' },
        { id: 's4', title: "Can't Hold Us", artist: 'Macklemore & Ryan Lewis' },
      ],
    },
    study: {
      id: 'pl-2',
      title: 'Focus & Study',
      songs: [
        { id: 's5', title: 'Lofi Hip Hop Radio', artist: 'ChilledCow' },
        { id: 's6', title: 'Coffee Shop Ambience', artist: 'Café Music' },
        { id: 's7', title: 'Peaceful Piano', artist: 'Ludovico Einaudi' },
        { id: 's8', title: 'Study Beats', artist: 'LoFi Girl' },
      ],
    },
    chill: {
      id: 'pl-3',
      title: 'Chill Vibes',
      songs: [
        { id: 's9', title: 'Blinding Lights', artist: 'The Weeknd' },
        { id: 's10', title: 'Levitating', artist: 'Dua Lipa' },
        { id: 's11', title: 'Good Days', artist: 'SZA' },
        { id: 's12', title: 'Peaches', artist: 'Justin Bieber' },
      ],
    },
  };

  const lowerPrompt = prompt.toLowerCase();
  
  if (lowerPrompt.includes('workout') || lowerPrompt.includes('gym') || lowerPrompt.includes('exercise')) {
    return playlists.workout;
  } else if (lowerPrompt.includes('study') || lowerPrompt.includes('focus') || lowerPrompt.includes('concentrate')) {
    return playlists.study;
  } else {
    return playlists.chill;
  }
};
