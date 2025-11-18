import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generatePasskeyAuthenticationOptions, verifyPasskeyAuthentication, getStoredChallenge, removeChallenge } from '@/lib/passkeys';

// Generate authentication options
export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Find user
    const user = await db.user.findUnique({
      where: { email },
    });

    if (!user || !user.passkeyCredentialId || !user.passkeyPublicKey) {
      return NextResponse.json({ error: 'User not found or no passkey registered' }, { status: 404 });
    }

    // Generate authentication options
    const options = generatePasskeyAuthenticationOptions(email, user.passkeyCredentialId);

    return NextResponse.json({
      userId: user.id,
      options,
    });
  } catch (error) {
    console.error('Login options error:', error);
    return NextResponse.json({ error: 'Failed to generate login options' }, { status: 500 });
  }
}

// Verify authentication
export async function PUT(request: NextRequest) {
  try {
    const { email, credential } = await request.json();

    if (!email || !credential) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Find user
    const user = await db.user.findUnique({
      where: { email },
    });

    if (!user || !user.passkeyPublicKey) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Get stored challenge
    const expectedChallenge = getStoredChallenge(email);
    if (!expectedChallenge) {
      return NextResponse.json({ error: 'Invalid or expired challenge' }, { status: 400 });
    }

    // Verify authentication
    const verification = await verifyPasskeyAuthentication(
      email,
      credential,
      expectedChallenge,
      user.passkeyPublicKey,
      Number(user.passkeyCounter || 0)
    );

    if (verification.verified) {
      // Update counter
      await db.user.update({
        where: { id: user.id },
        data: {
          passkeyCounter: BigInt(verification.counter || 0),
        },
      });

      // Remove challenge
      removeChallenge(email);

      return NextResponse.json({
        success: true,
        userId: user.id,
        email: user.email,
        name: user.name,
      });
    }

    return NextResponse.json({ error: 'Authentication failed' }, { status: 400 });
  } catch (error) {
    console.error('Authentication verification error:', error);
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}