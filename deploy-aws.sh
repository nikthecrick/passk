#!/bin/bash

# 🚀 AWS Ubuntu Quick Deployment Script
# This script automates the deployment of Encrypted Webchat on AWS Ubuntu

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}[SETUP]${NC} $1"
}

# Check if running as root
if [[ $EUID -eq 0 ]]; then
    print_error "This script should not be run as root. Run as ubuntu user."
    exit 1
fi

# Get user inputs
print_header "AWS Ubuntu Deployment for Passk"
echo "Please provide the following information:"

read -p "Domain name (e.g., yourdomain.com): " DOMAIN
read -p "Your email for SSL certificate: " EMAIL
read -p "GitHub repository URL (or leave empty to skip): " REPO_URL

if [[ -z "$DOMAIN" ]]; then
    print_error "Domain name is required!"
    exit 1
fi

print_status "Starting deployment for domain: $DOMAIN"

# Update system
print_header "Updating System..."
sudo apt update && sudo apt upgrade -y

# Install essential tools
print_header "Installing Essential Tools..."
sudo apt install -y curl wget git unzip software-properties-common htop

# Install Node.js
print_header "Installing Node.js 22.x (Current LTS)..."
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Verify Node.js installation
NODE_VERSION=$(node --version)
print_status "Node.js installed: $NODE_VERSION"

# Install PM2
print_header "Installing PM2..."
sudo npm install -g pm2

# Install Nginx
print_header "Installing Nginx..."
sudo apt install -y nginx
sudo systemctl start nginx
sudo systemctl enable nginx

# Install Certbot
print_header "Installing Certbot for SSL..."
sudo apt install -y certbot python3-certbot-nginx

# Create app directory
print_header "Setting Up Application Directory..."
cd /var/www/
if [[ ! -d "passk" ]]; then
    sudo mkdir passk
fi
sudo chown ubuntu:ubuntu passk
cd passk

# Clone repository if provided
if [[ -n "$REPO_URL" ]]; then
    print_header "Cloning Repository..."
    # Check if directory is not empty
    if [[ -n "$(ls -A .)" ]]; then
        print_warning "Directory not empty. Backing up existing files..."
        mkdir -p backup_$(date +%Y%m%d_%H%M%S)
        cp -r * backup_$(date +%Y%m%d_%H%M%S)/ 2>/dev/null || true
    fi
    git clone $REPO_URL .
else
    print_warning "No repository provided. You'll need to upload files manually."
    # Create basic structure
    mkdir -p src src/app src/components src/lib src/hooks db
fi

# Install Node.js dependencies (if package.json exists)
if [[ -f "package.json" ]]; then
    print_header "Installing Node.js Dependencies..."
    npm install
    
    # Generate Prisma client
    if [[ -f "prisma/schema.prisma" ]]; then
        print_header "Setting Up Database..."
        npx prisma generate
        mkdir -p db
        npx prisma db push
    fi
    
    # Build application
    print_header "Building Application..."
    npm run build
else
    print_warning "package.json not found. Please upload your application files."
fi

# Create production environment file
print_header "Creating Environment Configuration..."
cat > .env.production << EOF
DATABASE_URL="file:/var/www/passk/db/production.db"

# HTTPS Configuration
NEXTAUTH_URL=https://$DOMAIN
NODE_ENV=production

# WebAuthn/Passkey Configuration
RP_ID=$DOMAIN
RP_NAME=Passk
ORIGIN=https://$DOMAIN
EOF

print_status "Environment file created at .env.production"

# Get SSL certificate
print_header "Obtaining SSL Certificate..."
sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --email $EMAIL --agree-tos --no-eff-email --redirect

# Setup Nginx configuration
print_header "Configuring Nginx..."
sudo tee /etc/nginx/sites-available/passk > /dev/null << EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;
    return 301 https://\$server_name\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN www.$DOMAIN;

    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # Security Headers
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Application Proxy
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # WebSocket Support
    location /api/socket/io {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Gzip Compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript application/javascript application/xml+rss application/json;
}
EOF

# Enable site
sudo ln -sf /etc/nginx/sites-available/passk /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# Test and restart Nginx
sudo nginx -t
sudo systemctl restart nginx

# Create PM2 configuration
print_header "Setting Up PM2..."
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'passk',
    script: 'npm',
    args: 'start',
    cwd: '/var/www/passk',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env_file: '/var/www/passk/.env.production'
  }]
};
EOF

# Start application with PM2
print_header "Setting Up PM2..."

# Check if app already running
if pm2 list | grep -q "passk"; then
    print_warning "Application already running. Stopping first..."
    pm2 stop passk
    pm2 delete passk
fi

pm2 start ecosystem.config.js
pm2 save
pm2 startup

# Setup firewall
print_header "Configuring Firewall..."
sudo ufw --force reset
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

# Setup automatic SSL renewal
print_header "Setting Up SSL Auto-Renewal..."
echo "0 12 * * * /usr/bin/certbot renew --quiet" | sudo crontab -

# Create backup script
print_header "Setting Up Backups..."
cat > backup-db.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/var/www/passk/backups"
DB_FILE="/var/www/passk/db/production.db"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR
if [[ -f "$DB_FILE" ]]; then
    cp $DB_FILE $BACKUP_DIR/production_$DATE.db
    gzip $BACKUP_DIR/production_$DATE.db
    # Keep only last 7 days of backups
    find $BACKUP_DIR -name "*.gz" -mtime +7 -delete
fi
EOF

chmod +x backup-db.sh
echo "0 2 * * * /var/www/passk/backup-db.sh" | crontab -

# Final status check
print_header "Deployment Status Check"

echo ""
print_status "✅ System updated and packages installed"
print_status "✅ Node.js $NODE_VERSION installed"
print_status "✅ PM2 process manager installed"
print_status "✅ Nginx configured with SSL"
print_status "✅ SSL certificate obtained for $DOMAIN"
print_status "✅ Firewall configured"
print_status "✅ Passk application started with PM2"
print_status "✅ Auto-restart and backups configured"

echo ""
print_header "🎉 Deployment Complete!"
echo ""
echo "Your Passk application is now live at:"
echo "🌐 https://$DOMAIN"
echo ""
echo "Useful commands:"
echo "📊 PM2 status: pm2 status"
echo "📋 PM2 logs: pm2 logs passk"
echo "🔥 Restart app: pm2 restart passk"
echo "🌐 Nginx status: sudo systemctl status nginx"
echo "🔒 SSL status: sudo certbot certificates"
echo ""
print_warning "Remember to:"
echo "1. Test Passkey registration in your browser"
echo "2. Verify WebSocket connections work"
echo "3. Check that all pages load over HTTPS"
echo "4. Monitor application logs regularly"
echo ""
print_status "Deployment completed successfully! 🚀"