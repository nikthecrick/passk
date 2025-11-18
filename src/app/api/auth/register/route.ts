import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generatePasskeyRegistrationOptions, verifyPasskeyRegistration, getStoredChallenge, removeChallenge } from '@/lib/passkeys';

// Register new user with passkey
export async function POST(request: NextRequest) {
  try {
    const { email, name } = await request.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Check if user already exists
    const existingUser = await db.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ error: 'User already exists' }, { status: 400 });
    }

    // Create user in database
    const user = await db.user.create({
      data: {
        email,
        name,
      },
    });

    // Generate passkey registration options
    const options = generatePasskeyRegistrationOptions(user.id, email, name);

    return NextResponse.json({
      userId: user.id,
      options,
    });
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}

// Verify passkey registration
export async function PUT(request: NextRequest) {
  try {
    const { userId, credential } = await request.json();

    if (!userId || !credential) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Get stored challenge
    const expectedChallenge = getStoredChallenge(userId);
    if (!expectedChallenge) {
      return NextResponse.json({ error: 'Invalid or expired challenge' }, { status: 400 });
    }

    // Verify registration
    const verification = await verifyPasskeyRegistration(userId, credential, expectedChallenge);

    if (verification.verified && verification.credentialId && verification.publicKey) {
      // Update user with passkey info
      await db.user.update({
        where: { id: userId },
        data: {
          passkeyCredentialId: verification.credentialId,
          passkeyPublicKey: verification.publicKey,
          passkeyCounter: BigInt(verification.counter || 0),
        },
      });

      // Remove challenge
      removeChallenge(userId);

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Registration verification failed' }, { status: 400 });
  } catch (error) {
    console.error('Registration verification error:', error);
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}