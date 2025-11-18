# 🔐 HTTPS Setup Guide for Encrypted Webchat

This guide explains how to properly configure HTTPS for the encrypted webchat application, which is **required** for Passkey authentication to work.

## 🚨 Why HTTPS is Required

Passkeys (WebAuthn) **require a secure context** to function properly:
- **Security**: Private keys never leave secure contexts
- **Trust**: Browsers only allow Passkeys on HTTPS domains
- **Compliance**: FIDO2/WebAuthn standards mandate secure connections
- **Protection**: Prevents man-in-the-middle attacks

## 🛠️ Development Setup

### Option 1: Use Next.js Experimental HTTPS (Recommended)

1. **Generate SSL certificates** (one-time setup):
```bash
npm run setup-ssl
```

2. **Start development server with HTTPS**:
```bash
npm run dev:https
```

3. **Accept the security warning** in your browser:
   - Visit `https://localhost:3000`
   - Click "Advanced" → "Proceed to localhost (unsafe)"
   - This is normal for self-signed certificates

### Option 2: Manual Certificate Setup

1. **Generate certificates manually**:
```bash
mkdir -p certificates
openssl genrsa -out certificates/server.key 2048
openssl req -new -key certificates/server.key -out certificates/server.csr -subj "/C=US/ST=State/L=City/O=Organization/OU=OrgUnit/CN=localhost"
openssl x509 -req -days 365 -in certificates/server.csr -signkey certificates/server.key -out certificates/server.crt
```

2. **Start server with certificates**:
```bash
next dev -p 3000 --experimental-https
```

## 🌐 Production Setup

### Option 1: Vercel (Recommended)
```bash
# Deploy to Vercel - HTTPS is automatic
npm install -g vercel
vercel --prod
```

### Option 2: Custom Domain with SSL

1. **Obtain SSL certificate** from a trusted CA:
   - Let's Encrypt (free)
   - Cloudflare (free)
   - DigiCert, Comodo, etc. (paid)

2. **Configure your domain**:
```bash
# Update environment variables
NEXTAUTH_URL=https://yourdomain.com
RP_ID=yourdomain.com
ORIGIN=https://yourdomain.com
```

3. **Deploy with reverse proxy** (Nginx example):
```nginx
server {
    listen 443 ssl http2;
    server_name yourdomain.com;
    
    ssl_certificate /path/to/certificate.crt;
    ssl_certificate_key /path/to/private.key;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 🔧 Environment Configuration

### Development (.env.local)
```env
# HTTPS Configuration
NEXTAUTH_URL=https://localhost:3000
NODE_ENV=development

# WebAuthn/Passkey Configuration
RP_ID=localhost
RP_NAME=Encrypted Chat
ORIGIN=https://localhost:3000
```

### Production (.env.production)
```env
# HTTPS Configuration
NEXTAUTH_URL=https://yourdomain.com
NODE_ENV=production

# WebAuthn/Passkey Configuration
RP_ID=yourdomain.com
RP_NAME=Encrypted Chat
ORIGIN=https://yourdomain.com
```

## 🔍 Testing HTTPS Setup

### 1. Verify Certificate
```bash
# Check certificate details
openssl s_client -connect localhost:3000 -servername localhost
```

### 2. Test Passkey Registration
1. Open `https://localhost:3000`
2. Try to register a new account
3. Check browser console for any security errors

### 3. WebSocket Connection
1. Open browser DevTools → Network tab
2. Start a chat session
3. Verify WebSocket connects over `wss://` (secure WebSocket)

## 🚨 Common Issues & Solutions

### Issue: "Passkey not available"
**Cause**: Not using HTTPS
**Solution**: Ensure you're accessing via `https://localhost:3000`

### Issue: "NET::ERR_CERT_AUTHORITY_INVALID"
**Cause**: Self-signed certificate in development
**Solution**: Click "Advanced" → "Proceed to localhost (unsafe)"

### Issue: WebSocket connection fails
**Cause**: Mixed content (HTTP vs HTTPS)
**Solution**: Ensure all connections use HTTPS/WSS

### Issue: CORS errors
**Cause**: Origin mismatch in configuration
**Solution**: Update `ORIGIN` environment variable

## 🔄 SSL Certificate Renewal

### Self-Signed Certificates (Development)
```bash
# Renew after 1 year
npm run setup-ssl
```

### Let's Encrypt (Production)
```bash
# Auto-renewal setup
certbot renew --dry-run
crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

## 🛡️ Security Best Practices

### 1. Use Strong SSL Configuration
```nginx
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512;
ssl_prefer_server_ciphers off;
```

### 2. Enable HSTS
```nginx
add_header Strict-Transport-Security "max-age=63072000" always;
```

### 3. Monitor Certificate Expiry
```bash
# Check expiry
openssl x509 -in certificate.crt -noout -dates
```

## 🚀 Quick Start Commands

```bash
# 1. Setup SSL (first time only)
npm run setup-ssl

# 2. Start HTTPS development server
npm run dev:https

# 3. Visit https://localhost:3000
# 4. Accept security warning
# 5. Test Passkey registration
```

## 📱 Browser Compatibility

Passkeys work on modern browsers with HTTPS:
- ✅ Chrome 67+
- ✅ Firefox 60+
- ✅ Safari 14+
- ✅ Edge 79+
- ❌ HTTP connections (by design)

---

**Remember**: HTTPS is not optional for Passkeys - it's a fundamental security requirement! 🔒