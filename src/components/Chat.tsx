'use client';

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Send, Lock, Users, MessageSquare, Check, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useSocket } from '@/hooks/useSocket';

interface User {
  id: string;
  email: string;
  name?: string;
}

interface ChatSession {
  id: string;
  participant: User;
  lastMessage: string;
  unreadCount: number;
}

interface Message {
  id: string;
  sender: User;
  content: string;
  timestamp: string;
  encrypted: boolean;
  messageKey?: string;
}

interface ChatProps {
  currentUser: User;
  onLogout: () => void;
}

export default function Chat({ currentUser, onLogout }: ChatProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [newChatEmail, setNewChatEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [userTyping, setUserTyping] = useState<string | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // WebSocket connection
  const { 
    isConnected, 
    newMessage: wsNewMessage, 
    typingIndicator, 
    sendMessage: wsSendMessage,
    sendTyping: wsSendTyping 
  } = useSocket({ userId: currentUser.id });

  // Load chat sessions on mount
  useEffect(() => {
    loadChatSessions();
  }, [currentUser.id]);

  // Load messages when session is selected
  useEffect(() => {
    if (selectedSession) {
      loadMessages(selectedSession.id);
    }
  }, [selectedSession]);

  // Handle WebSocket new messages
  useEffect(() => {
    if (wsNewMessage && selectedSession && wsNewMessage.sessionId === selectedSession.id) {
      const message: Message = {
        id: Date.now().toString(), // Temporary ID
        sender: { id: wsNewMessage.senderId, email: '', name: '' },
        content: wsNewMessage.content,
        timestamp: wsNewMessage.timestamp,
        encrypted: true,
      };
      setMessages(prev => [...prev, message]);
    }
  }, [wsNewMessage, selectedSession]);

  // Handle typing indicators
  useEffect(() => {
    if (typingIndicator && selectedSession && typingIndicator.sessionId === selectedSession.id) {
      if (typingIndicator.isTyping) {
        setUserTyping(typingIndicator.senderId);
      } else {
        setUserTyping(null);
      }
    }
  }, [typingIndicator, selectedSession]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadChatSessions = async () => {
    try {
      const response = await fetch(`/api/chat/session?userId=${currentUser.id}`);
      const data = await response.json();

      if (response.ok) {
        setSessions(data.sessions);
      } else {
        toast.error('Failed to load chat sessions');
      }
    } catch (error) {
      console.error('Load sessions error:', error);
      toast.error('Failed to load chat sessions');
    } finally {
      setLoadingSessions(false);
    }
  };

  const loadMessages = async (sessionId: string) => {
    try {
      const response = await fetch(`/api/chat/messages?sessionId=${sessionId}&userId=${currentUser.id}`);
      const data = await response.json();

      if (response.ok) {
        setMessages(data.messages);
      } else {
        toast.error('Failed to load messages');
      }
    } catch (error) {
      console.error('Load messages error:', error);
      toast.error('Failed to load messages');
    }
  };

  const startNewChat = async () => {
    if (!newChatEmail) {
      toast.error('Please enter an email address');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/chat/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          participantEmail: newChatEmail,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        toast.success('Chat session started!');
        setNewChatEmail('');
        loadChatSessions(); // Refresh sessions
        // Select the new session
        const newSession = {
          id: data.sessionId,
          participant: data.participant,
          lastMessage: new Date().toISOString(),
          unreadCount: 0,
        };
        setSelectedSession(newSession);
      } else {
        toast.error(data.error || 'Failed to start chat');
      }
    } catch (error) {
      console.error('Start chat error:', error);
      toast.error('Failed to start chat');
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedSession) {
      return;
    }

    const tempMessage = newMessage;
    setNewMessage('');

    try {
      // Send via WebSocket for real-time delivery
      if (isConnected) {
        wsSendMessage({
          sessionId: selectedSession.id,
          senderId: currentUser.id,
          receiverId: selectedSession.participant.id,
          content: tempMessage,
        });
      }

      // Also send via HTTP for persistent storage
      const response = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: selectedSession.id,
          senderId: currentUser.id,
          receiverId: selectedSession.participant.id,
          content: tempMessage,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // Add message to local state if WebSocket didn't handle it
        if (!isConnected) {
          const message: Message = {
            id: data.messageId,
            sender: currentUser,
            content: tempMessage,
            timestamp: data.timestamp,
            encrypted: true,
          };
          setMessages(prev => [...prev, message]);
        }
      } else {
        toast.error(data.error || 'Failed to send message');
        setNewMessage(tempMessage); // Restore message on failure
      }
    } catch (error) {
      console.error('Send message error:', error);
      toast.error('Failed to send message');
      setNewMessage(tempMessage); // Restore message on failure
    }
  };

  const handleTyping = (isTyping: boolean) => {
    if (selectedSession && isConnected) {
      setIsTyping(isTyping);
      wsSendTyping({
        sessionId: selectedSession.id,
        receiverId: selectedSession.participant.id,
        isTyping,
      });
    }
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  return (
    <div className="h-screen flex bg-background">
      {/* Sidebar */}
      <div className="w-80 border-r bg-card">
        <div className="p-4 border-b">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-xl font-semibold flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Encrypted Chat
            </h1>
            <Button variant="outline" size="sm" onClick={onLogout}>
              Logout
            </Button>
          </div>
          
          <div className="flex gap-2">
            <Input
              placeholder="Email to start chat"
              value={newChatEmail}
              onChange={(e) => setNewChatEmail(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && startNewChat()}
            />
            <Button 
              onClick={startNewChat} 
              disabled={isLoading || !newChatEmail}
              size="sm"
            >
              {isLoading ? '...' : <Users className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          {loadingSessions ? (
            <div className="p-4 text-center text-muted-foreground">
              Loading chats...
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              No chats yet. Start a new conversation!
            </div>
          ) : (
            <div className="p-2">
              {sessions.map((session) => (
                <Card
                  key={session.id}
                  className={`mb-2 cursor-pointer transition-colors ${
                    selectedSession?.id === session.id 
                      ? 'bg-primary/10 border-primary' 
                      : 'hover:bg-accent'
                  }`}
                  onClick={() => setSelectedSession(session)}
                >
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">
                          {session.participant.name || session.participant.email}
                        </p>
                        <p className="text-sm text-muted-foreground truncate">
                          {session.participant.email}
                        </p>
                      </div>
                      {session.unreadCount > 0 && (
                        <Badge variant="destructive" className="ml-2">
                          {session.unreadCount}
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedSession ? (
          <>
            {/* Chat Header */}
            <div className="p-4 border-b bg-card">
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <h2 className="font-semibold">
                    {selectedSession.participant.name || selectedSession.participant.email}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedSession.participant.email}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    E2E Encrypted
                  </Badge>
                  <Badge variant={isConnected ? "default" : "destructive"} className="flex items-center gap-1">
                    <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                    {isConnected ? 'Connected' : 'Offline'}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 p-4">
              {messages.length === 0 ? (
                <div className="text-center text-muted-foreground">
                  No messages yet. Start the conversation!
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${
                        message.sender.id === currentUser.id ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <div
                        className={`max-w-[70%] rounded-lg p-3 ${
                          message.sender.id === currentUser.id
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted'
                        }`}
                      >
                        {message.encrypted && (
                          <div className="flex items-center gap-1 mb-1">
                            <Lock className="h-3 w-3" />
                            <span className="text-xs opacity-70">Encrypted</span>
                          </div>
                        )}
                        <p className="text-sm">{message.content}</p>
                        <p className="text-xs opacity-70 mt-1">
                          {formatTimestamp(message.timestamp)}
                        </p>
                      </div>
                    </div>
                  ))}
                  {userTyping && userTyping !== currentUser.id && (
                    <div className="flex justify-start">
                      <div className="bg-muted rounded-lg p-3">
                        <div className="flex items-center gap-1">
                          <div className="flex gap-1">
                            <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                            <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                            <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                          </div>
                          <span className="text-xs text-muted-foreground ml-2">typing...</span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </ScrollArea>

            {/* Message Input */}
            <div className="p-4 border-t bg-card">
              <div className="flex gap-2">
                <Input
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => {
                    setNewMessage(e.target.value);
                    handleTyping(e.target.value.length > 0);
                  }}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  onBlur={() => handleTyping(false)}
                />
                <Button onClick={sendMessage} disabled={!newMessage.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Select a chat to start messaging</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}