'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface UseSocketProps {
  userId?: string;
}

interface MessageData {
  sessionId: string;
  senderId: string;
  content: string;
  timestamp: string;
}

interface TypingData {
  sessionId: string;
  senderId: string;
  isTyping: boolean;
}

export const useSocket = ({ userId }: UseSocketProps) => {
  const [isConnected, setIsConnected] = useState(false);
  const [newMessage, setNewMessage] = useState<MessageData | null>(null);
  const [typingIndicator, setTypingIndicator] = useState<TypingData | null>(null);
  const [messageRead, setMessageRead] = useState<{ sessionId: string; messageId: string } | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    // Initialize socket connection
    const socket = io(
      process.env.NODE_ENV === 'production' 
        ? '' 
        : 'https://localhost:3000', 
      {
        path: '/api/socket/io',
        addTrailingSlash: false,
        // Handle HTTPS in development
        ...(process.env.NODE_ENV === 'development' && {
          secure: true,
          rejectUnauthorized: false // Allow self-signed certificates in development
        }),
        transports: ['websocket', 'polling']
      }
    );

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to WebSocket server');
      setIsConnected(true);
      
      // Join with user ID if available
      if (userId) {
        socket.emit('join', userId);
      }
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from WebSocket server');
      setIsConnected(false);
    });

    // Listen for new messages
    socket.on('newMessage', (data: MessageData) => {
      setNewMessage(data);
    });

    // Listen for typing indicators
    socket.on('userTyping', (data: TypingData) => {
      setTypingIndicator(data);
    });

    // Listen for message read receipts
    socket.on('messageRead', (data: { sessionId: string; messageId: string }) => {
      setMessageRead(data);
    });

    return () => {
      socket.disconnect();
    };
  }, [userId]);

  // Join with user ID when it changes
  useEffect(() => {
    if (socketRef.current && userId && isConnected) {
      socketRef.current.emit('join', userId);
    }
  }, [userId, isConnected]);

  const sendMessage = (data: {
    sessionId: string;
    senderId: string;
    receiverId: string;
    content: string;
  }) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit('sendMessage', data);
    }
  };

  const sendTyping = (data: {
    sessionId: string;
    receiverId: string;
    isTyping: boolean;
  }) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit('typing', data);
    }
  };

  const markAsRead = (data: {
    sessionId: string;
    messageId: string;
    senderId: string;
  }) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit('markAsRead', data);
    }
  };

  // Clear events after handling
  useEffect(() => {
    if (newMessage) {
      setNewMessage(null);
    }
  }, [newMessage]);

  useEffect(() => {
    if (typingIndicator) {
      // Clear typing indicator after 3 seconds
      const timer = setTimeout(() => {
        setTypingIndicator(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [typingIndicator]);

  useEffect(() => {
    if (messageRead) {
      setMessageRead(null);
    }
  }, [messageRead]);

  return {
    isConnected,
    newMessage,
    typingIndicator,
    messageRead,
    sendMessage,
    sendTyping,
    markAsRead,
  };
};