/**
 * Chat Context for MelodyMind
 * Manages chat state across the app and communicates with backend
 */

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { chatService } from '../services/chatService';
import {
  ChatSummary,
  ChatDetailResponse,
  GeneratedPlaylist,
} from '../types/api';

// ============================================================================
// Types
// ============================================================================

export interface Message {
  id: string;
  type: 'user' | 'ai';
  content: string;
  playlist?: GeneratedPlaylist;
  audioUri?: string;
  imageUri?: string;
  pending?: boolean;
  timestamp: Date;
}

export interface ThinkingStep {
  id: string;
  text: string;
  timestamp: number;
}

interface ChatContextType {
  chats: ChatSummary[];
  currentChat: ChatDetailResponse | null;
  messages: Message[];
  isLoading: boolean;
  isSending: boolean;
  thinkingSteps: ThinkingStep[];
  isThinking: boolean;
  loadChats: () => Promise<void>;
  selectChat: (chatId: string) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  uploadImage: (imageUri: string) => Promise<void>;
  uploadImageWithCaption: (imageUri: string, caption?: string) => Promise<void>;
  startNewChat: () => void;
  deleteChat: (chatId: string) => Promise<void>;
  updateChatTitle: (chatId: string, title: string) => Promise<void>;
  clearCurrentChat: () => Promise<void>;
}

// ============================================================================
// Context
// ============================================================================

const ChatContext = createContext<ChatContextType | undefined>(undefined);

// ============================================================================
// Welcome Message
// ============================================================================

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  type: 'ai',
  content: "Hello! I'm your AI music companion. Tell me what kind of music you're in the mood for, or describe a scene and I'll create the perfect playlist!",
  timestamp: new Date(),
};

// ============================================================================
// Provider
// ============================================================================

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [currentChat, setCurrentChat] = useState<ChatDetailResponse | null>(null);
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [thinkingSteps, setThinkingSteps] = useState<ThinkingStep[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const thinkingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Thinking step messages that simulate agent activity
  const THINKING_STEPS = [
    'Understanding your request...',
    'Analyzing mood and context...',
    'Searching music database...',
    'Finding matching tracks...',
    'Curating personalized playlist...',
    'Generating response...',
  ];

  /**
   * Start the thinking animation with simulated steps
   */
  const startThinking = useCallback(() => {
    setIsThinking(true);
    setThinkingSteps([]);
    let stepIndex = 0;
    
    // Add first step immediately
    const addStep = () => {
      if (stepIndex < THINKING_STEPS.length) {
        setThinkingSteps(prev => [
          ...prev,
          {
            id: `step-${Date.now()}-${stepIndex}`,
            text: THINKING_STEPS[stepIndex],
            timestamp: Date.now(),
          },
        ]);
        stepIndex++;
      }
    };
    
    addStep();
    
    // Add subsequent steps at intervals
    thinkingIntervalRef.current = setInterval(() => {
      addStep();
    }, 1500);
  }, []);

  /**
   * Stop the thinking animation
   */
  const stopThinking = useCallback(() => {
    setIsThinking(false);
    if (thinkingIntervalRef.current) {
      clearInterval(thinkingIntervalRef.current);
      thinkingIntervalRef.current = null;
    }
    // Clear steps after a delay
    setTimeout(() => {
      setThinkingSteps([]);
    }, 1000);
  }, []);

  /**
   * Load all chats for the current user
   */
  const loadChats = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await chatService.listChats({ limit: 50, offset: 0 });
      setChats(response.chats);
    } catch (error) {
      console.error('Failed to load chats:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Select and load a specific chat
   */
  const selectChat = useCallback(async (chatId: string) => {
    setIsLoading(true);
    try {
      const chat = await chatService.getChat(chatId);
      setCurrentChat(chat);
      
      console.log('Loading chat messages:', chat.messages);
      
      // Convert backend messages to local format, including playlists and images
      const localMessages: Message[] = chat.messages.map((msg, index) => {
        console.log(`Message ${index}:`, {
          role: msg.role,
          content: msg.content,
          image_url: msg.image_url,
          has_playlist: !!msg.playlist
        });
        
        return {
          id: `${chatId}-${index}`,
          type: msg.role === 'user' ? 'user' : 'ai',
          content: msg.content,
          playlist: msg.playlist || undefined,
          imageUri: msg.image_url || undefined,
          timestamp: new Date(chat.created_at),
        };
      });
      
      console.log('Converted local messages:', localMessages);
      
      // Ensure there's at least a welcome message
      if (localMessages.length === 0) {
        localMessages.push(WELCOME_MESSAGE);
      }
      
      setMessages(localMessages);
    } catch (error) {
      console.error('Failed to load chat:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Send a message and get AI response
   */
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim()) return;

    // Add user message immediately for optimistic UI
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      type: 'user',
      content: text,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMessage]);
    setIsSending(true);
    startThinking();

    try {
      const response = await chatService.sendMessage({
        message: text,
        chat_id: currentChat?.id,
        mode: 'text',
        include_web_search: true,
      });

      // Add AI response
      const aiMessage: Message = {
        id: `ai-${Date.now()}`,
        type: 'ai',
        content: response.message,
        playlist: response.playlist,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, aiMessage]);

      // Update current chat ID if this is a new chat
      if (!currentChat && response.chat_id) {
        try {
          const newChat = await chatService.getChat(response.chat_id);
          setCurrentChat(newChat);
          // Refresh chat list to include the new chat
          loadChats();
        } catch (err) {
          console.error('Failed to fetch new chat details:', err);
        }
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      // Add error message
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        type: 'ai',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsSending(false);
      stopThinking();
    }
  }, [currentChat, loadChats, startThinking, stopThinking]);

  /**
   * Upload an image and add it as a message
   */
  const uploadImage = useCallback(async (imageUri: string) => {
    if (!imageUri) return;

    // Add pending image message for optimistic UI
    const pendingId = `pending-image-${Date.now()}`;
    const pendingMessage: Message = {
      id: pendingId,
      type: 'user',
      content: '',
      imageUri,
      pending: true,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, pendingMessage]);

    try {
      // First ensure we have a chat ID
      let chatId = currentChat?.id;
      if (!chatId) {
        // Create a new chat by sending an empty message first
        const response = await chatService.sendMessage({
          message: '',
          mode: 'text',
          include_web_search: false,
        });
        chatId = response.chat_id;
        
        if (chatId) {
          const newChat = await chatService.getChat(chatId);
          setCurrentChat(newChat);
          loadChats();
        }
      }

      if (!chatId) {
        throw new Error('Failed to create chat for image upload');
      }

      // Upload the image
      const uploadResult = await chatService.uploadImage(chatId, imageUri);
      
      // Update the pending message to show it's uploaded
      setMessages(prev => prev.map(m => 
        m.id === pendingId 
          ? { ...m, imageUri: uploadResult.image_url, pending: false, id: uploadResult.message_id }
          : m
      ));

      // The backend will need to process this image for AI analysis
      // You might want to trigger an AI response here or wait for user to send a text message

    } catch (error) {
      console.error('Failed to upload image:', error);
      // Remove the pending message on error
      setMessages(prev => prev.filter(m => m.id !== pendingId));
      
      // Add error message
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        type: 'ai',
        content: 'Sorry, I failed to upload the image. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    }
  }, [currentChat, loadChats]);

  /**
   * Upload an image with optional caption and get AI analysis
   */
  const uploadImageWithCaption = useCallback(async (imageUri: string, caption?: string) => {
    if (!imageUri) return;

    // Add pending message with image and caption
    const pendingId = `pending-image-caption-${Date.now()}`;
    const pendingMessage: Message = {
      id: pendingId,
      type: 'user',
      content: caption || '',
      imageUri,
      pending: true,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, pendingMessage]);
    startThinking();

    try {
      // First ensure we have a chat ID
      let chatId = currentChat?.id;
      if (!chatId) {
        // Create a new chat by sending an empty message first
        const response = await chatService.sendMessage({
          message: caption || 'Shared an image',
          mode: 'text',
          include_web_search: false,
        });
        chatId = response.chat_id;
        
        if (chatId) {
          const newChat = await chatService.getChat(chatId);
          setCurrentChat(newChat);
          await loadChats();
        }
      }

      if (!chatId) {
        throw new Error('Failed to create chat for image upload');
      }

      // Upload the image with analysis
      const analysisResult = await chatService.uploadImageWithAnalysis(chatId, imageUri, caption);
      
      // Remove the pending message
      setMessages(prev => prev.filter(m => m.id !== pendingId));
      
      // Add the user message with image
      const userMessage: Message = {
        id: `user-${Date.now()}`,
        type: 'user',
        content: caption || '',
        imageUri: analysisResult.image_url,
        timestamp: new Date(),
      };
      
      // Add the AI response
      const aiMessage: Message = {
        id: `ai-${Date.now()}`,
        type: 'ai',
        content: analysisResult.message,
        playlist: analysisResult.playlist ? {
          id: analysisResult.playlist.id,
          title: analysisResult.playlist.title,
          description: analysisResult.playlist.description,
          songs: analysisResult.playlist.songs,
        } : undefined,
        timestamp: new Date(),
      };
      
      setMessages(prev => [...prev, userMessage, aiMessage]);
      
      // Update current chat to reflect the new messages
      try {
        const updatedChat = await chatService.getChat(chatId);
        setCurrentChat(updatedChat);
        await loadChats();
      } catch (err) {
        console.error('Failed to fetch updated chat details:', err);
      }

    } catch (error) {
      console.error('Failed to upload image with analysis:', error);
      
      // Remove the pending message on error
      setMessages(prev => prev.filter(m => m.id !== pendingId));
      
      // Add error message
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        type: 'ai',
        content: 'Sorry, I failed to analyze the image. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      stopThinking();
    }
  }, [currentChat, loadChats, startThinking, stopThinking]);

  /**
   * Start a new chat (reset state)
   */
  const startNewChat = useCallback(() => {
    setCurrentChat(null);
    setMessages([
      {
        id: 'welcome',
        type: 'ai',
        content: "Hello! I'm your AI music companion. Tell me what kind of music you're in the mood for!",
        timestamp: new Date(),
      },
    ]);
  }, []);

  /**
   * Delete a chat
   */
  const deleteChat = useCallback(async (chatId: string) => {
    try {
      await chatService.deleteChat(chatId);
      setChats(prev => prev.filter(c => c.id !== chatId));
      
      // If we deleted the current chat, start a new one
      if (currentChat?.id === chatId) {
        startNewChat();
      }
    } catch (error) {
      console.error('Failed to delete chat:', error);
      throw error;
    }
  }, [currentChat, startNewChat]);

  /**
   * Update a chat's title
   */
  const updateChatTitle = useCallback(async (chatId: string, title: string) => {
    try {
      await chatService.updateChat(chatId, { title });
      setChats(prev => prev.map(c => 
        c.id === chatId ? { ...c, title } : c
      ));
    } catch (error) {
      console.error('Failed to update chat title:', error);
      throw error;
    }
  }, []);

  /**
   * Clear messages in the current chat
   */
  const clearCurrentChat = useCallback(async () => {
    if (!currentChat?.id) {
      // Just reset to welcome if no current chat
      setMessages([WELCOME_MESSAGE]);
      return;
    }

    try {
      await chatService.clearChat(currentChat.id);
      setMessages([WELCOME_MESSAGE]);
    } catch (error) {
      console.error('Failed to clear chat:', error);
      throw error;
    }
  }, [currentChat]);

  // ============================================================================
  // Context Value
  // ============================================================================

  const value: ChatContextType = {
    chats,
    currentChat,
    messages,
    isLoading,
    isSending,
    thinkingSteps,
    isThinking,
    loadChats,
    selectChat,
    sendMessage,
    uploadImage,
    uploadImageWithCaption,
    startNewChat,
    deleteChat,
    updateChatTitle,
    clearCurrentChat,
  };

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
}

// ============================================================================
// Hook
// ============================================================================

export function useChat() {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
}
