# 🚀 AWS Ubuntu Deployment Checklist

Quick reference checklist for deploying Encrypted Webchat on AWS Ubuntu VM.

## 📋 Pre-Deployment Checklist

- [ ] AWS EC2 instance launched (Ubuntu 22.04 LTS)
- [ ] Security group configured (SSH:22, HTTP:80, HTTPS:443)
- [ ] Domain name pointing to EC2 public IP
- [ ] SSH key pair downloaded and accessible

## 🔧 One-Command Deployment (Recommended)

```bash
# SSH into your EC2 instance
ssh -i your-key.pem ubuntu@your-ec2-ip

# Download and run deployment script
curl -fsSL https://raw.githubusercontent.com/yourusername/encrypted-webchat/main/deploy-aws.sh | bash

# Or upload and run manually
scp -i your-key.pem deploy-aws.sh ubuntu@your-ec2-ip:~/
ssh -i your-key.pem ubuntu@your-ec2-ip "./deploy-aws.sh"
```

## 🛠️ Manual Deployment Steps

### 1. System Setup (5 minutes)
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 22.x (Current LTS)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs npm

# Install PM2 and Nginx
sudo npm install -g pm2
sudo apt install -y nginx
```

### 2. SSL Certificate (5 minutes)
```bash
# Install Certbot
sudo apt install -y certbot python3-certbot-nginx

# Get SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com --email your@email.com --agree-tos --redirect
```

### 3. Application Setup (10 minutes)
```bash
# Clone and setup application
cd /var/www/
sudo mkdir encrypted-chat && sudo chown ubuntu:ubuntu encrypted-chat
cd encrypted-chat
git clone https://github.com/yourusername/encrypted-webchat.git .

# Install dependencies and build
npm install
npm run build
npx prisma generate
npx prisma db push
```

### 4. Configuration (5 minutes)
```bash
# Create environment file
nano .env.production
# Add production configuration (see AWS-DEPLOYMENT.md)

# Configure Nginx
sudo nano /etc/nginx/sites-available/encrypted-chat
# Add Nginx configuration (see AWS-DEPLOYMENT.md)

# Enable site
sudo ln -s /etc/nginx/sites-available/encrypted-chat /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo systemctl restart nginx
```

### 5. Start Application (2 minutes)
```bash
# Create PM2 config
nano ecosystem.config.js
# Add PM2 configuration (see AWS-DEPLOYMENT.md)

# Start with PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

## 🔍 Post-Deployment Verification

- [ ] Visit https://yourdomain.com → loads correctly
- [ ] SSL certificate valid (green padlock)
- [ ] Passkey registration works
- [ ] Chat functionality works
- [ ] WebSocket connection established
- [ ] Mobile responsive design works

## 🛡️ Security Setup

### Firewall (2 minutes)
```bash
sudo ufw enable
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'
```

### Fail2Ban (3 minutes)
```bash
sudo apt install -y fail2ban
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

## 📊 Monitoring Commands

```bash
# Application status
pm2 status
pm2 logs encrypted-chat

# System resources
htop
free -h
df -h

# Web server
sudo systemctl status nginx
sudo tail -f /var/log/nginx/error.log

# SSL certificate
sudo certbot certificates
```

## 🔄 Updates & Maintenance

### Update Application
```bash
cd /var/www/encrypted-chat
git pull origin main
npm install
npm run build
pm2 restart encrypted-chat
```

### Renew SSL (Automatic)
```bash
# Check auto-renewal
sudo certbot renew --dry-run

# Manual renewal if needed
sudo certbot renew
```

## 🚨 Common Issues & Fixes

### Directory Already Exists Error
**Problem**: `mkdir: cannot create directory 'encrypted-chat': File exists`
**Solution**: The deployment script now handles this automatically:
```bash
# Script will check if directory exists first
if [[ ! -d "encrypted-chat" ]]; then
    sudo mkdir encrypted-chat
fi

# If you still get this error, remove and recreate:
sudo rm -rf /var/www/encrypted-chat
# Then run script again
```

### PM2 Process Already Running
**Problem**: Application already running when trying to deploy
**Solution**: The script now handles this automatically:
```bash
# Script checks and stops existing processes:
if pm2 list | grep -q "encrypted-chat"; then
    pm2 stop encrypted-chat
    pm2 delete encrypted-chat
fi

# Manual fix if needed:
pm2 stop encrypted-chat
pm2 delete encrypted-chat
```

### Port 3000 Already in Use
**Problem**: Another process using port 3000
**Solution**:
```bash
# Find process using port 3000
sudo lsof -i :3000

# Kill the process
sudo kill -9 <PID>

# Restart application
pm2 restart encrypted-chat
```

### SSL Certificate Issues
**Problem**: Certificate errors or renewal failures
**Solution**:
```bash
# Check certificate status
sudo certbot certificates

# Manual renewal
sudo certbot renew

# Test Nginx configuration
sudo nginx -t
sudo systemctl restart nginx
```

### Git Clone Permission Issues
**Problem**: Permission denied when cloning repository
**Solution**:
```bash
# Fix directory permissions
sudo chown -R ubuntu:ubuntu /var/www/encrypted-chat
cd /var/www/encrypted-chat

# Or use sudo for git clone
sudo git clone https://github.com/yourusername/encrypted-webchat.git .
sudo chown -R ubuntu:ubuntu .
```

### Application Won't Start
**Problem**: PM2 shows app as "errored"
**Solution**:
```bash
# Check PM2 logs
pm2 logs encrypted-chat --lines 50

# Check if build completed
ls -la /var/www/encrypted-chat/.next

# Rebuild if needed
cd /var/www/encrypted-chat
npm run build
pm2 restart encrypted-chat
```

### Database Permission Issues
**Problem**: SQLite database permission errors
**Solution**:
```bash
# Fix database permissions
sudo chown -R ubuntu:ubuntu /var/www/encrypted-chat/db
chmod 755 /var/www/encrypted-chat/db

# Recreate database
rm /var/www/encrypted-chat/db/production.db
npx prisma db push
```

### WebSocket Connection Issues
**Problem**: Real-time features not working
**Solution**:
```bash
# Check Nginx WebSocket configuration
sudo nginx -t | grep -i websocket

# Verify WebSocket location block exists
grep -A 10 "location /api/socket/io" /etc/nginx/sites-available/encrypted-chat

# Restart services
sudo systemctl restart nginx
pm2 restart encrypted-chat
```

## 📈 Performance Optimization

### Enable Caching (Add to Nginx config)
```nginx
location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}
```

### Monitor Resources
```bash
# PM2 monitoring
pm2 monit

# System monitoring
htop
iotop
```

## 🎯 Production Recommendations

1. **Use larger instance** (t3.small or higher) for production
2. **Set up monitoring** (CloudWatch, New Relic, etc.)
3. **Configure backups** (AWS S3, automated snapshots)
4. **Load balancer** for high availability
5. **CDN** (CloudFront) for static assets
6. **Database** upgrade to PostgreSQL for scaling
7. **Redis** for session storage

## 📞 Support & Troubleshooting

### Check Application Logs
```bash
# PM2 logs
pm2 logs encrypted-chat

# Nginx logs
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log

# System logs
sudo journalctl -u nginx -f
```

### Database Issues
```bash
# Check database file
ls -la /var/www/encrypted-chat/db/

# Reset database if needed
rm /var/www/encrypted-chat/db/production.db
npx prisma db push
```

### Performance Issues
```bash
# Check memory usage
free -h
pm2 show encrypted-chat

# Check disk space
df -h

# Restart services
sudo systemctl restart nginx
pm2 restart encrypted-chat
```

---

## 🎉 Quick Deployment Summary

**Total Time**: ~30 minutes
**Cost**: Free tier (t3.micro) or ~$15/month (t3.small)
**SSL**: Free with Let's Encrypt
**Monitoring**: PM2 + Nginx logs included

Your secure encrypted chat will be live at: **https://yourdomain.com** 🔐

---

**Need help? Check AWS-DEPLOYMENT.md for detailed instructions!**