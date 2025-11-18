#!/bin/bash

# Generate self-signed SSL certificates for development
# This creates certificates needed for HTTPS development with Passkeys

echo "🔐 Generating SSL certificates for development..."

# Create certificates directory
mkdir -p certificates

# Generate private key
openssl genrsa -out certificates/server.key 2048

# Generate certificate signing request
openssl req -new -key certificates/server.key -out certificates/server.csr -subj "/C=US/ST=State/L=City/O=Organization/OU=OrgUnit/CN=localhost"

# Generate self-signed certificate
openssl x509 -req -days 365 -in certificates/server.csr -signkey certificates/server.key -out certificates/server.crt

echo "✅ SSL certificates generated successfully!"
echo ""
echo "📝 Important notes:"
echo "- These are self-signed certificates for development only"
echo "- Your browser will show security warnings - this is normal"
echo "- In production, use proper SSL certificates from a CA"
echo ""
echo "🚀 To start the development server with HTTPS:"
echo "npm run dev:https"