import { Server as NetServer } from 'http';
import { NextApiRequest, NextApiResponse } from 'next';
import { Server as ServerIO } from 'socket.io';

export const config = {
  api: {
    bodyParser: false,
  },
};

const SocketHandler = (req: NextApiRequest, res: NextApiResponse & { socket: any }) => {
  if (res.socket.server.io) {
    console.log('Socket is already running');
  } else {
    console.log('Socket is initializing');
    const httpServer: NetServer = res.socket.server as any;
    const io = new ServerIO(httpServer, {
      path: '/api/socket/io',
      addTrailingSlash: false,
      cors: {
        origin: process.env.ORIGIN || "https://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true
      },
      // Handle HTTPS in production
      ...(process.env.NODE_ENV === 'production' && {
        secure: true,
        transports: ['websocket', 'polling']
      })
    });

    // Store user sessions
    const userSockets = new Map<string, string>(); // userId -> socketId

    io.on('connection', (socket) => {
      console.log('Client connected:', socket.id);

      // User joins with their userId
      socket.on('join', (userId: string) => {
        userSockets.set(userId, socket.id);
        socket.userId = userId;
        console.log(`User ${userId} joined with socket ${socket.id}`);
      });

      // Handle sending messages in real-time
      socket.on('sendMessage', async (data) => {
        const { sessionId, senderId, receiverId, content } = data;
        
        try {
          // Send to receiver if they're online
          const receiverSocketId = userSockets.get(receiverId);
          if (receiverSocketId) {
            io.to(receiverSocketId).emit('newMessage', {
              sessionId,
              senderId,
              content,
              timestamp: new Date().toISOString(),
            });
          }

          // Send confirmation to sender
          socket.emit('messageSent', {
            sessionId,
            timestamp: new Date().toISOString(),
          });
        } catch (error) {
          console.error('Error sending message via WebSocket:', error);
          socket.emit('messageError', {
            error: 'Failed to send message',
          });
        }
      });

      // Handle typing indicators
      socket.on('typing', (data) => {
        const { sessionId, receiverId, isTyping } = data;
        const receiverSocketId = userSockets.get(receiverId);
        
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('userTyping', {
            sessionId,
            senderId: socket.userId,
            isTyping,
          });
        }
      });

      // Handle read receipts
      socket.on('markAsRead', (data) => {
        const { sessionId, messageId, senderId } = data;
        const senderSocketId = userSockets.get(senderId);
        
        if (senderSocketId) {
          io.to(senderSocketId).emit('messageRead', {
            sessionId,
            messageId,
          });
        }
      });

      // Handle disconnection
      socket.on('disconnect', () => {
        if (socket.userId) {
          userSockets.delete(socket.userId);
          console.log(`User ${socket.userId} disconnected`);
        }
        console.log('Client disconnected:', socket.id);
      });
    });

    res.socket.server.io = io;
  }
  res.end();
};

export default SocketHandler;