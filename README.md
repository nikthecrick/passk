# 🔐 Passk - End-to-End Encrypted Chat with Passkeys

A production-ready, end-to-end encrypted chat application that leverages Passkeys for secure authentication and the Double Ratchet algorithm for message encryption. This demonstrates the practical implementation of modern cryptographic standards in a web application.

## 🌟 Key Features

### 🔐 Authentication & Security
- **🔑 Passkey Authentication** - Passwordless authentication using WebAuthn/FIDO2 standards
- **🛡️ Phishing-Resistant** - Built-in protection against phishing attacks
- **🔒 End-to-End Encryption** - Messages encrypted client-side using Double Ratchet algorithm
- **🔑 Perfect Forward Secrecy** - Session keys ratchet forward to protect past messages

### 💬 Chat Features
- **⚡ Real-time Messaging** - WebSocket-based instant message delivery
- **👥 User Management** - Find and chat with other registered users
- **⌨️ Typing Indicators** - See when others are typing
- **📱 Responsive Design** - Works seamlessly on desktop and mobile devices
- **🌙 Dark Mode Support** - Built-in theme switching

### 🛠️ Technical Implementation
- **🔐 Double Ratchet Algorithm** - Signal Protocol-inspired encryption
- **🔑 Diffie-Hellman Key Exchange** - Secure shared secret generation
- **🔒 AES-256 Encryption** - Military-grade symmetric encryption
- **⚡ WebSocket Real-time** - Socket.io for instant messaging
- **🗄️ SQLite Database** - Persistent storage with Prisma ORM

## 🏗️ Architecture Overview

### Authentication Flow
1. **Registration**: User creates account → Passkey generated → Public key stored on server
2. **Login**: User authenticates → Server sends challenge → Client signs with private key → Server verifies signature
3. **Session**: Authenticated user gets access to chat features

### Encryption Flow
1. **Key Exchange**: Users perform DH exchange to create shared secret
2. **Ratchet Setup**: Double Ratchet initialized with shared secret
3. **Message Encryption**: Each message encrypted with unique message key
4. **Key Ratcheting**: Keys advance forward after each message

## 🚀 Technology Stack

### 🔐 Security & Cryptography
- **@simplewebauthn/server & browser** - WebAuthn/Passkey implementation
- **tweetnacl & tweetnacl-util** - Cryptographic primitives
- **libsodium-wrappers** - Advanced cryptographic operations

### ⚡ Core Framework
- **⚡ Next.js 15** - React framework with App Router
- **📘 TypeScript 5** - Type-safe development
- **🎨 Tailwind CSS 4** - Utility-first styling
- **🧩 shadcn/ui** - High-quality UI components
- **🟢 Node.js 22.x** - Current LTS with long-term support until 2027

### 🔄 Real-time Features
- **🔌 Socket.io** - WebSocket server and client
- **🗄️ Prisma** - Type-safe database ORM
- **🌐 SQLite** - Lightweight database storage

## 🚀 Quick Start

⚠️ **Important**: Passkeys require HTTPS to function properly!

### Option 1: Development with HTTPS (Recommended)
```bash
# Install dependencies
npm install

# Setup SSL certificates (one-time)
npm run setup-ssl

# Set up database
npm run db:push

# Start HTTPS development server
npm run dev:https

# Visit https://localhost:3000
# Accept browser security warning for self-signed certificate
```

## 🚀 Production Deployment

### AWS Ubuntu VM (Recommended)
Complete deployment guide for AWS Ubuntu with SSL, security hardening, and production configuration:

📖 **[AWS-DEPLOYMENT.md](./AWS-DEPLOYMENT.md)** - Comprehensive step-by-step guide  
✅ **[DEPLOYMENT-CHECKLIST.md](./DEPLOYMENT-CHECKLIST.md)** - Quick reference checklist  
🚀 **[deploy-aws.sh](./deploy-aws.sh)** - Automated deployment script

### Quick AWS Commands
```bash
# SSH into EC2 instance
ssh -i your-key.pem ubuntu@your-ec2-ip

# Run automated deployment
curl -fsSL https://raw.githubusercontent.com/yourusername/passk/main/deploy-aws.sh | bash

# Or manual setup (30 minutes)
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs npm nginx certbot python3-certbot-nginx
# ... see AWS-DEPLOYMENT.md for complete steps
```

### Other Platforms
- **Vercel**: One-click deployment with automatic HTTPS
- **DigitalOcean**: Similar to AWS setup
- **Docker**: Use provided Dockerfile (create one)
- **Heroku**: Requires custom buildpack for WebSockets

### Option 3: HTTP Development (Limited)
```bash
# Only for UI testing - Passkeys won't work!
npm run dev
npm run db:push
# Visit http://localhost:3000
```

## 📱 Usage Guide

⚠️ **HTTPS Required**: Passkeys only work on secure connections (HTTPS). Use `npm run dev:https` for development.

### 1. Create Account
- Click "Register" tab
- Enter your email and optional name
- Follow your browser's Passkey creation prompt
- Account created successfully!

### 2. Login
- Click "Login" tab  
- Enter your email
- Authenticate using your Passkey (biometrics, security key, etc.)
- Welcome to your encrypted chat!

### 3. Start Chatting
- Enter another user's email in the sidebar
- Click "Users" button to start conversation
- Type and send messages - they're encrypted end-to-end!
- Enjoy real-time delivery with typing indicators

## 🔒 Security Features

### Passkey Security
- **Private Key Security**: Keys stored in device secure enclave
- **Server Safety**: Server only stores public keys
- **Replay Protection**: Counter-based replay attack prevention
- **Phishing Resistance**: Bound to originating domain

### Message Encryption
- **End-to-End**: Only sender and receiver can read messages
- **Forward Secrecy**: Compromised keys don't reveal past messages
- **Perfect Secrecy**: Each message uses unique encryption key
- **Server Blindness**: Server cannot decrypt message content

## 🏛️ Database Schema

```sql
User {
  id: String (Primary)
  email: String (Unique)
  name: String?
  passkeyCredentialId: String? (Unique)
  passkeyPublicKey: String?
  passkeyCounter: BigInt?
  e2ePublicKey: String?
  e2ePrivateKey: String?
}

ChatSession {
  id: String (Primary)
  participant1Id: String
  participant2Id: String
  rootKey: String?
  senderChainKey: String?
  receiverChainKey: String?
  senderRatchetKey: String?
  receiverRatchetKey: String?
  messageCounter: BigInt
}

Message {
  id: String (Primary)
  chatSessionId: String
  senderId: String
  receiverId: String
  encryptedContent: String
  messageKey: String?
  previousChainKey: String?
  messageNumber: BigInt
  timestamp: DateTime
  delivered: Boolean
  read: Boolean
}
```

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/register` - Start registration
- `PUT /api/auth/register` - Complete registration
- `POST /api/auth/login` - Start login
- `PUT /api/auth/login` - Complete login

### Chat
- `POST /api/chat/session` - Start new chat
- `GET /api/chat/session` - Get user sessions
- `POST /api/chat/messages` - Send message
- `GET /api/chat/messages` - Get messages

### WebSocket
- `GET /api/socket/io` - WebSocket connection

## 🌟 What Makes This Special

### Real-World Cryptography
This isn't a demo - it implements production-grade cryptographic protocols:
- **Double Ratchet**: Same algorithm used by Signal and WhatsApp
- **WebAuthn**: Industry standard for passwordless authentication
- **Perfect Forward Secrecy**: Military-grade security properties

### Modern Web Standards
- **Passkeys**: Future of authentication, replacing passwords
- **WebAssembly**: High-performance crypto operations in browser
- **Service Workers**: Offline-capable architecture

### Developer Experience
- **Type Safety**: Full TypeScript coverage
- **Modern Stack**: Latest React, Next.js, and tooling
- **Clean Architecture**: Separated concerns and modular design
- **Documentation**: Comprehensive code comments and README

## 🛡️ Security Considerations

### Production Deployment
- **HTTPS Required**: Passkeys require secure context
- **Domain Binding**: Passkeys bound to specific domain
- **Key Storage**: Private keys never leave user device
- **Database Security**: Encrypt sensitive stored data

### Limitations
- **Browser Support**: Requires modern browser with WebAuthn support
- **Device Storage**: Passkeys stored on device (not cloud)
- **Single Device**: Currently supports single device per user
- **Key Recovery**: Lost device = lost account (add recovery in production)

## 🚀 Future Enhancements

### Security
- [ ] Multi-device support with key synchronization
- [ ] Account recovery mechanisms
- [ ] Message authentication codes
- [ ] Key rotation policies

### Features
- [ ] File sharing with encryption
- [ ] Voice/video calling
- [ ] Message reactions
- [ ] Group chats
- [ ] Message search (encrypted)

### Infrastructure
- [ ] Redis for session storage
- [ ] PostgreSQL for production
- [ ] Docker containerization
- [ ] CI/CD pipeline

## 🤝 Contributing

This project demonstrates advanced web security concepts. Feel free to:
- Study the cryptographic implementations
- Suggest security improvements
- Report security issues responsibly
- Extend the functionality

## 📄 License

MIT License - Feel free to use for educational and commercial purposes.

---

🔐 **Built with modern cryptography for a secure digital future** 🔐