import nacl from 'tweetnacl';
import { encodeBase64, decodeBase64 } from 'tweetnacl-util';

// Key pair generation for E2E encryption
export function generateKeyPair() {
  const keyPair = nacl.box.keyPair();
  return {
    publicKey: encodeBase64(keyPair.publicKey),
    privateKey: encodeBase64(keyPair.secretKey),
  };
}

// Diffie-Hellman key exchange
export function performDHExchange(privateKey: string, publicKey: string) {
  const privKey = decodeBase64(privateKey);
  const pubKey = decodeBase64(publicKey);
  
  const sharedSecret = nacl.scalarMult(privKey, pubKey);
  return encodeBase64(sharedSecret);
}

// Symmetric encryption using shared secret
export function encryptMessage(message: string, sharedSecret: string) {
  const secret = decodeBase64(sharedSecret);
  const nonce = nacl.randomBytes(24);
  const messageBytes = new TextEncoder().encode(message);
  
  const encrypted = nacl.secretbox(messageBytes, nonce, secret);
  
  return {
    encrypted: encodeBase64(encrypted),
    nonce: encodeBase64(nonce),
  };
}

// Symmetric decryption using shared secret
export function decryptMessage(encrypted: string, nonce: string, sharedSecret: string) {
  const secret = decodeBase64(sharedSecret);
  const nonceBytes = decodeBase64(nonce);
  const encryptedBytes = decodeBase64(encrypted);
  
  const decrypted = nacl.secretbox.open(encryptedBytes, nonceBytes, secret);
  
  if (!decrypted) {
    throw new Error('Decryption failed');
  }
  
  return new TextDecoder().decode(decrypted);
}

// Generate random bytes for various purposes
export function generateRandomBytes(length: number) {
  return encodeBase64(nacl.randomBytes(length));
}

// Double Ratchet implementation
export class DoubleRatchet {
  private rootKey: Uint8Array;
  private chainKey?: Uint8Array;
  private ratchetKeyPair: nacl.BoxKeyPair;
  private messageCounter: number = 0;
  private previousRatchetKey?: Uint8Array;

  constructor(rootKey: string) {
    this.rootKey = decodeBase64(rootKey);
    this.ratchetKeyPair = nacl.box.keyPair();
  }

  // Derive chain key from root key
  private deriveChainKey(): Uint8Array {
    const context = new TextEncoder().encode('chain_key_derivation');
    const hash = nacl.hash(this.rootKey);
    return hash.slice(0, 32);
  }

  // Derive message key from chain key
  private deriveMessageKey(): Uint8Array {
    if (!this.chainKey) {
      this.chainKey = this.deriveChainKey();
    }
    
    const context = new TextEncoder().encode('message_key_derivation');
    const hash = nacl.hash(this.chainKey);
    const messageKey = hash.slice(0, 32);
    
    // Update chain key for next message
    this.chainKey = hash.slice(32, 64);
    
    return messageKey;
  }

  // Encrypt message using current ratchet state
  encryptMessage(message: string): { encrypted: string; nonce: string; messageKey: string } {
    const messageKey = this.deriveMessageKey();
    const nonce = nacl.randomBytes(24);
    const messageBytes = new TextEncoder().encode(message);
    
    const encrypted = nacl.secretbox(messageBytes, nonce, messageKey);
    
    this.messageCounter++;
    
    return {
      encrypted: encodeBase64(encrypted),
      nonce: encodeBase64(nonce),
      messageKey: encodeBase64(messageKey),
    };
  }

  // Decrypt message using provided message key
  decryptMessage(encrypted: string, nonce: string, messageKey: string): string {
    const key = decodeBase64(messageKey);
    const nonceBytes = decodeBase64(nonce);
    const encryptedBytes = decodeBase64(encrypted);
    
    const decrypted = nacl.secretbox.open(encryptedBytes, nonceBytes, key);
    
    if (!decrypted) {
      throw new Error('Message decryption failed');
    }
    
    return new TextDecoder().decode(decrypted);
  }

  // Perform ratchet step (when receiving message from other party)
  ratchetStep(theirPublicKey: string) {
    this.previousRatchetKey = this.ratchetKeyPair.secretKey;
    this.ratchetKeyPair = nacl.box.keyPair();
    
    const sharedSecret = nacl.scalarMult(
      this.ratchetKeyPair.secretKey,
      decodeBase64(theirPublicKey)
    );
    
    // Update root key with new shared secret
    const newRootKey = nacl.hash(Buffer.concat([this.rootKey, sharedSecret]));
    this.rootKey = newRootKey.slice(0, 32);
    
    // Reset chain key
    this.chainKey = undefined;
    this.messageCounter = 0;
  }

  // Get current public ratchet key
  getPublicKey(): string {
    return encodeBase64(this.ratchetKeyPair.publicKey);
  }

  // Get current root key (for storage)
  getRootKey(): string {
    return encodeBase64(this.rootKey);
  }

  // Get current chain key (for storage)
  getChainKey(): string {
    return this.chainKey ? encodeBase64(this.chainKey) : '';
  }

  // Set chain key (for loading from storage)
  setChainKey(chainKey: string) {
    this.chainKey = decodeBase64(chainKey);
  }
}

// Utility to create initial shared secret between two users
export function createInitialSharedSecret(user1PrivateKey: string, user2PublicKey: string): string {
  return performDHExchange(user1PrivateKey, user2PublicKey);
}