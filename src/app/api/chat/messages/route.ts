import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { DoubleRatchet } from '@/lib/crypto';

// Send a message
export async function POST(request: NextRequest) {
  try {
    const { sessionId, senderId, receiverId, content } = await request.json();

    if (!sessionId || !senderId || !receiverId || !content) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Get chat session
    const session = await db.chatSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return NextResponse.json({ error: 'Chat session not found' }, { status: 404 });
    }

    // Get sender's E2E keys
    const sender = await db.user.findUnique({
      where: { id: senderId },
      select: { e2ePrivateKey: true },
    });

    if (!sender?.e2ePrivateKey) {
      return NextResponse.json({ error: 'Sender E2E keys not found' }, { status: 400 });
    }

    // Initialize ratchet with session state
    const ratchet = new DoubleRatchet(session.rootKey);
    
    if (session.senderChainKey) {
      ratchet.setChainKey(session.senderChainKey);
    }

    // Encrypt message
    const encrypted = ratchet.encryptMessage(content);

    // Get next message number
    const messageNumber = session.messageCounter + BigInt(1);

    // Save message
    const message = await db.message.create({
      data: {
        chatSessionId: sessionId,
        senderId,
        receiverId,
        encryptedContent: encrypted.encrypted,
        messageKey: encrypted.messageKey,
        messageNumber,
      },
    });

    // Update session with new ratchet state
    await db.chatSession.update({
      where: { id: sessionId },
      data: {
        senderChainKey: ratchet.getChainKey(),
        messageCounter: messageNumber,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({
      messageId: message.id,
      timestamp: message.timestamp,
      messageNumber: Number(messageNumber),
    });
  } catch (error) {
    console.error('Send message error:', error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}

// Get messages for a chat session
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const userId = searchParams.get('userId');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    if (!sessionId || !userId) {
      return NextResponse.json({ error: 'Session ID and User ID are required' }, { status: 400 });
    }

    // Verify user is part of the chat session
    const session = await db.chatSession.findUnique({
      where: { id: sessionId },
      select: { participant1Id: true, participant2Id: true },
    });

    if (!session || (session.participant1Id !== userId && session.participant2Id !== userId)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Get messages
    const messages = await db.message.findMany({
      where: { chatSessionId: sessionId },
      include: {
        sender: {
          select: { id: true, email: true, name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
      skip: offset,
    });

    // Get user's E2E private key for decryption
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { e2ePrivateKey: true },
    });

    if (!user?.e2ePrivateKey) {
      return NextResponse.json({ error: 'E2E keys not found' }, { status: 400 });
    }

    // Decrypt messages
    const decryptedMessages = await Promise.all(
      messages.map(async (message) => {
        try {
          // In a real implementation, we'd need to handle ratchet state properly
          // For now, we'll return the encrypted content with decryption info
          return {
            id: message.id,
            sender: message.sender,
            encrypted: true,
            content: message.encryptedContent,
            messageKey: message.messageKey,
            timestamp: message.timestamp,
            messageNumber: Number(message.messageNumber),
            delivered: message.delivered,
            read: message.read,
          };
        } catch (error) {
          console.error('Failed to decrypt message:', error);
          return {
            id: message.id,
            sender: message.sender,
            encrypted: true,
            content: '[Decryption failed]',
            timestamp: message.timestamp,
            error: true,
          };
        }
      })
    );

    return NextResponse.json({
      messages: decryptedMessages.reverse(), // Reverse to show chronological order
      hasMore: messages.length === limit,
    });
  } catch (error) {
    console.error('Get messages error:', error);
    return NextResponse.json({ error: 'Failed to get messages' }, { status: 500 });
  }
}