# 🚀 AWS Ubuntu Deployment Guide

Complete manual for deploying the Encrypted Webchat application on AWS Ubuntu VM with HTTPS and production-ready configuration.

## 📋 Prerequisites

- AWS Account with EC2 access
- Domain name (recommended for production)
- Basic Linux command line knowledge

## 🏗️ Step 1: Launch AWS EC2 Instance

### 1.1 Create EC2 Instance
1. Log into AWS Console → EC2
2. Click "Launch Instances"
3. Choose **Ubuntu Server 22.04 LTS**
4. Select instance type: **t3.micro** (free tier) or **t3.small** (recommended)
5. Configure instance details:
   - Network: Default VPC
   - Subnet: Default subnet
   - Auto-assign Public IP: **Enable**
6. Add storage: 20 GB SSD (minimum)
7. Configure security group:
   - SSH: Port 22 (Your IP)
   - HTTP: Port 80 (Anywhere)
   - HTTPS: Port 443 (Anywhere)
8. Launch instance and create/download key pair

### 1.2 Connect to Instance
```bash
# Make key file executable
chmod 400 your-key-pair.pem

# Connect via SSH
ssh -i your-key-pair.pem ubuntu@your-ec2-public-ip
```

## 🛠️ Step 2: System Setup

### 2.1 Update System
```bash
# Update package lists
sudo apt update && sudo apt upgrade -y

# Install essential tools
sudo apt install -y curl wget git unzip software-properties-common
```

### 2.2 Install Node.js 22.x (Current LTS)
```bash
# Add NodeSource repository
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -

# Install Node.js
sudo apt install -y nodejs

# Verify installation
node --version  # Should show v22.x.x
npm --version   # Should show 10.x.x
```

### 2.3 Install PM2 (Process Manager)
```bash
sudo npm install -g pm2
```

### 2.4 Install Nginx (Reverse Proxy)
```bash
sudo apt install -y nginx
sudo systemctl start nginx
sudo systemctl enable nginx
```

## 🌐 Step 3: Domain & SSL Setup

### 3.1 Point Domain to EC2
1. Go to your domain registrar
2. Create A record: `yourdomain.com` → `your-ec2-public-ip`
3. Create A record: `www.yourdomain.com` → `your-ec2-public-ip`
4. Wait for DNS propagation (5-30 minutes)

### 3.2 Install Certbot for SSL
```bash
# Install Certbot and Nginx plugin
sudo apt install -y certbot python3-certbot-nginx

# Get SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Follow prompts:
# - Enter email
# - Agree to terms
# - Choose redirect option (2)
```

### 3.3 Setup Auto-Renewal
```bash
# Test auto-renewal
sudo certbot renew --dry-run

# Add cron job for auto-renewal
sudo crontab -e
# Add this line:
0 12 * * * /usr/bin/certbot renew --quiet
```

## 📁 Step 4: Deploy Application

### 4.1 Clone Repository
```bash
# Create app directory
cd /var/www/
sudo mkdir encrypted-chat
sudo chown ubuntu:ubuntu encrypted-chat
cd encrypted-chat

# Clone your repository (replace with your repo)
git clone https://github.com/yourusername/encrypted-webchat.git .
```

**Note**: If running the script multiple times, it will now handle existing directories and applications gracefully by:
- Checking if directory exists before creating
- Backing up existing files before cloning
- Stopping existing PM2 processes before restarting

### 4.2 Install Dependencies
```bash
# Install Node.js dependencies
npm install

# Generate Prisma client
npx prisma generate

# Setup database
npx prisma db push
```

### 4.3 Configure Environment
```bash
# Create production environment file
nano .env.production
```

Add this content (replace with your values):
```env
DATABASE_URL="file:/var/www/encrypted-chat/db/production.db"

# HTTPS Configuration
NEXTAUTH_URL=https://yourdomain.com
NODE_ENV=production

# WebAuthn/Passkey Configuration
RP_ID=yourdomain.com
RP_NAME=Encrypted Chat
ORIGIN=https://yourdomain.com
```

### 4.4 Build Application
```bash
# Build for production
npm run build

# Create database directory
mkdir -p db
```

## 🔧 Step 5: Nginx Configuration

### 5.1 Create Nginx Config
```bash
sudo nano /etc/nginx/sites-available/encrypted-chat
```

Add this configuration:
```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;

    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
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
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }

    # WebSocket Support
    location /api/socket/io {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Gzip Compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript application/javascript application/xml+rss application/json;
}
```

### 5.2 Enable Site
```bash
# Enable the site
sudo ln -s /etc/nginx/sites-available/encrypted-chat /etc/nginx/sites-enabled/

# Remove default site
sudo rm /etc/nginx/sites-enabled/default

# Test Nginx configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

## 🚀 Step 6: Start Application with PM2

### 6.1 Create PM2 Config
```bash
nano ecosystem.config.js
```

Add this content:
```javascript
module.exports = {
  apps: [{
    name: 'encrypted-chat',
    script: 'npm',
    args: 'start',
    cwd: '/var/www/encrypted-chat',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env_file: '/var/www/encrypted-chat/.env.production'
  }]
};
```

### 6.2 Start Application
```bash
# Start with PM2
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
pm2 startup
# Follow the instructions (usually: sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u ubuntu --hp /home/ubuntu)
```

## 🔍 Step 7: Verify Deployment

### 7.1 Check Application Status
```bash
# Check PM2 status
pm2 status

# Check application logs
pm2 logs encrypted-chat

# Check Nginx status
sudo systemctl status nginx

# Check SSL certificate
sudo certbot certificates
```

### 7.2 Test in Browser
1. Visit `https://yourdomain.com`
2. Verify SSL certificate (green padlock)
3. Test Passkey registration
4. Test chat functionality
5. Check WebSocket connection in DevTools

## 🛡️ Step 8: Security Hardening

### 8.1 Firewall Configuration
```bash
# Enable UFW firewall
sudo ufw enable

# Allow SSH, HTTP, HTTPS
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'

# Check firewall status
sudo ufw status
```

### 8.2 Security Updates
```bash
# Install automatic security updates
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades

# Choose "Yes" for automatic updates
```

### 8.3 Fail2Ban for SSH Protection
```bash
# Install Fail2Ban
sudo apt install -y fail2ban

# Configure SSH protection
sudo nano /etc/fail2ban/jail.local
```

Add this content:
```ini
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3

[sshd]
enabled = true
port = ssh
logpath = /var/log/auth.log
maxretry = 3
```

```bash
# Restart Fail2Ban
sudo systemctl restart fail2ban
sudo systemctl enable fail2ban
```

## 📊 Step 9: Monitoring & Maintenance

### 9.1 Setup Monitoring
```bash
# Install htop for resource monitoring
sudo apt install -y htop

# Monitor system resources
htop

# Monitor application
pm2 monit
```

### 9.2 Log Management
```bash
# Setup log rotation for Nginx
sudo nano /etc/logrotate.d/nginx

# Add this if not present:
/var/log/nginx/*.log {
    daily
    missingok
    rotate 52
    compress
    delaycompress
    notifempty
    create 644 nginx adm
    sharedscripts
    postrotate
        if [ -f /var/run/nginx.pid ]; then
            kill -USR1 `cat /var/run/nginx.pid`
        fi
    endscript
}
```

### 9.3 Database Backups
```bash
# Create backup script
nano backup-db.sh
```

Add this content:
```bash
#!/bin/bash
BACKUP_DIR="/var/www/encrypted-chat/backups"
DB_FILE="/var/www/encrypted-chat/db/production.db"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR
cp $DB_FILE $BACKUP_DIR/production_$DATE.db
gzip $BACKUP_DIR/production_$DATE.db

# Keep only last 7 days of backups
find $BACKUP_DIR -name "*.gz" -mtime +7 -delete
```

```bash
# Make executable and add to cron
chmod +x backup-db.sh
crontab -e
# Add: 0 2 * * * /var/www/encrypted-chat/backup-db.sh
```

## 🔄 Step 10: Updates & Deployment

### 10.1 Update Application
```bash
# Go to app directory
cd /var/www/encrypted-chat

# Pull latest changes
git pull origin main

# Install new dependencies
npm install

# Rebuild application
npm run build

# Restart application
pm2 restart encrypted-chat
```

### 10.2 Database Migrations
```bash
# If database schema changes
npx prisma db push
# Or for production with migrations:
npx prisma migrate deploy
```

## 🚨 Troubleshooting

### Common Issues & Solutions

#### 1. SSL Certificate Issues
```bash
# Check certificate status
sudo certbot certificates

# Renew certificate manually
sudo certbot renew

# Check Nginx SSL config
sudo nginx -t
```

#### 2. Application Won't Start
```bash
# Check PM2 logs
pm2 logs encrypted-chat --lines 50

# Check if port 3000 is in use
sudo netstat -tlnp | grep :3000

# Kill any process using port 3000
sudo kill -9 <PID>
```

#### 3. WebSocket Connection Issues
```bash
# Check Nginx error logs
sudo tail -f /var/log/nginx/error.log

# Check application logs
pm2 logs encrypted-chat

# Test WebSocket connection
wscat -c wss://yourdomain.com/api/socket/io
```

#### 4. Passkey Authentication Fails
- Verify HTTPS is working (green padlock)
- Check domain matches RP_ID in environment
- Ensure SSL certificate is valid
- Check browser console for errors

#### 5. High Memory Usage
```bash
# Check memory usage
free -h
htop

# Restart PM2 if needed
pm2 restart encrypted-chat

# Consider upgrading instance size
```

## 📈 Performance Optimization

### 1. Enable Nginx Caching
Add to Nginx config:
```nginx
location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}
```

### 2. Enable Gzip (already in config)
### 3. Use CDN for static assets
### 4. Consider Redis for session storage in production

## 🎉 Deployment Complete!

Your encrypted webchat is now running on AWS Ubuntu with:
- ✅ HTTPS with Let's Encrypt
- ✅ Passkey authentication working
- ✅ Real-time messaging
- ✅ Auto-restart with PM2
- ✅ Security hardening
- ✅ Monitoring and backups

### Next Steps:
1. Test all functionality thoroughly
2. Set up monitoring alerts
3. Configure backup strategy
4. Plan for scaling if needed

### URLs:
- **Application**: https://yourdomain.com
- **SSL Status**: https://www.ssllabs.com/ssltest/
- **Monitoring**: SSH into server and run `pm2 monit`

---

**🔐 Your secure, production-ready encrypted chat is now live!**