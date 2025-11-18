import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateKeyPair, createInitialSharedSecret, DoubleRatchet } from '@/lib/crypto';

// Start a new chat session
export async function POST(request: NextRequest) {
  try {
    const { userId, participantEmail } = await request.json();

    if (!userId || !participantEmail) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Find participant
    const participant = await db.user.findUnique({
      where: { email: participantEmail },
    });

    if (!participant) {
      return NextResponse.json({ error: 'Participant not found' }, { status: 404 });
    }

    // Check if session already exists
    const existingSession = await db.chatSession.findFirst({
      where: {
        OR: [
          { participant1Id: userId, participant2Id: participant.id },
          { participant1Id: participant.id, participant2Id: userId },
        ],
      },
    });

    if (existingSession) {
      return NextResponse.json({
        sessionId: existingSession.id,
        participant: {
          id: participant.id,
          email: participant.email,
          name: participant.name,
        },
      });
    }

    // Generate E2E key pairs for both users if they don't exist
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user?.e2ePublicKey) {
      const userKeyPair = generateKeyPair();
      await db.user.update({
        where: { id: userId },
        data: {
          e2ePublicKey: userKeyPair.publicKey,
          e2ePrivateKey: userKeyPair.privateKey, // In production, encrypt this
        },
      });
    }

    if (!participant.e2ePublicKey) {
      const participantKeyPair = generateKeyPair();
      await db.user.update({
        where: { id: participant.id },
        data: {
          e2ePublicKey: participantKeyPair.publicKey,
          e2ePrivateKey: participantKeyPair.privateKey, // In production, encrypt this
        },
      });
    }

    // Get updated user data
    const updatedUser = await db.user.findUnique({ where: { id: userId } });
    const updatedParticipant = await db.user.findUnique({ where: { id: participant.id } });

    if (!updatedUser?.e2ePrivateKey || !updatedParticipant?.e2ePublicKey) {
      return NextResponse.json({ error: 'Failed to generate E2E keys' }, { status: 500 });
    }

    // Create initial shared secret using DH exchange
    const sharedSecret = createInitialSharedSecret(
      updatedUser.e2ePrivateKey,
      updatedParticipant.e2ePublicKey
    );

    // Initialize Double Ratchet
    const ratchet = new DoubleRatchet(sharedSecret);

    // Create chat session
    const chatSession = await db.chatSession.create({
      data: {
        participant1Id: userId,
        participant2Id: participant.id,
        rootKey: ratchet.getRootKey(),
        senderChainKey: ratchet.getChainKey(),
        senderRatchetKey: ratchet.getPublicKey(),
        messageCounter: BigInt(0),
      },
    });

    return NextResponse.json({
      sessionId: chatSession.id,
      participant: {
        id: participant.id,
        email: participant.email,
        name: participant.name,
      },
    });
  } catch (error) {
    console.error('Start chat error:', error);
    return NextResponse.json({ error: 'Failed to start chat' }, { status: 500 });
  }
}

// Get chat sessions for a user
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const sessions = await db.chatSession.findMany({
      where: {
        OR: [
          { participant1Id: userId },
          { participant2Id: userId },
        ],
      },
      include: {
        participant1: {
          select: { id: true, email: true, name: true },
        },
        participant2: {
          select: { id: true, email: true, name: true },
        },
        messages: {
          orderBy: { timestamp: 'desc' },
          take: 1,
          select: { timestamp: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formattedSessions = sessions.map(session => {
      const isParticipant1 = session.participant1Id === userId;
      const otherParticipant = isParticipant1 ? session.participant2 : session.participant1;
      
      return {
        id: session.id,
        participant: otherParticipant,
        lastMessage: session.messages[0]?.timestamp || session.createdAt,
        unreadCount: 0, // TODO: Implement unread count
      };
    });

    return NextResponse.json({ sessions: formattedSessions });
  } catch (error) {
    console.error('Get chat sessions error:', error);
    return NextResponse.json({ error: 'Failed to get chat sessions' }, { status: 500 });
  }
}