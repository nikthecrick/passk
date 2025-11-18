import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { base64url } from '@simplewebauthn/browser';

// Configuration for WebAuthn
const RP_ID = process.env.RP_ID || 'localhost';
const RP_NAME = process.env.RP_NAME || 'Encrypted Chat';
const ORIGIN = process.env.ORIGIN || (process.env.NODE_ENV === 'production' ? 'https://localhost:3000' : 'https://localhost:3000');

// Store for challenges (in production, use Redis or database)
const challenges = new Map<string, { challenge: string; timestamp: number }>();

// Clean up expired challenges (5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of challenges.entries()) {
    if (now - value.timestamp > 5 * 60 * 1000) {
      challenges.delete(key);
    }
  }
}, 60000);

// Generate registration options for new passkey
export function generatePasskeyRegistrationOptions(userId: string, email: string, name?: string) {
  const options = generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userID: new TextEncoder().encode(userId),
    userName: email,
    userDisplayName: name || email,
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
  });

  // Store challenge
  challenges.set(userId, {
    challenge: options.challenge,
    timestamp: Date.now(),
  });

  return options;
}

// Verify passkey registration response
export async function verifyPasskeyRegistration(
  userId: string,
  credential: any,
  expectedChallenge: string
) {
  try {
    const verification = await verifyRegistrationResponse({
      response: credential,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
    });

    if (verification.verified && verification.registrationInfo) {
      return {
        verified: true,
        credentialId: base64url.encode(verification.registrationInfo.credentialID),
        publicKey: base64url.encode(verification.registrationInfo.credentialPublicKey),
        counter: verification.registrationInfo.counter,
      };
    }

    return { verified: false };
  } catch (error) {
    console.error('Registration verification error:', error);
    return { verified: false };
  }
}

// Generate authentication options for existing passkey
export function generatePasskeyAuthenticationOptions(userEmail?: string, credentialId?: string) {
  const options = generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: 'preferred',
    allowCredentials: credentialId ? [{
      id: credentialId,
      type: 'public-key',
      transports: ['internal', 'usb', 'ble', 'nfc'],
    }] : [],
  });

  // Store challenge
  const challengeId = userEmail || 'anonymous';
  challenges.set(challengeId, {
    challenge: options.challenge,
    timestamp: Date.now(),
  });

  return options;
}

// Verify passkey authentication response
export async function verifyPasskeyAuthentication(
  userEmail: string,
  credential: any,
  expectedChallenge: string,
  storedPublicKey: string,
  storedCounter: number
) {
  try {
    const verification = await verifyAuthenticationResponse({
      response: credential,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      authenticator: {
        credentialPublicKey: base64url.toBuffer(storedPublicKey),
        counter: storedCounter,
      },
    });

    if (verification.verified) {
      return {
        verified: true,
        counter: verification.authenticationInfo.newCounter,
      };
    }

    return { verified: false };
  } catch (error) {
    console.error('Authentication verification error:', error);
    return { verified: false };
  }
}

// Get stored challenge for user
export function getStoredChallenge(userId: string): string | null {
  const stored = challenges.get(userId);
  if (stored && Date.now() - stored.timestamp < 5 * 60 * 1000) {
    return stored.challenge;
  }
  return null;
}

// Remove challenge after use
export function removeChallenge(userId: string) {
  challenges.delete(userId);
}