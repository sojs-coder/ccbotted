# Deployment Guide

This guide covers how to deploy the CCBotted Discord bot using Docker Compose.

## Prerequisites

1. **Docker and Docker Compose** installed on your system
   - Windows: [Docker Desktop](https://www.docker.com/products/docker-desktop/)
   - Linux: `sudo apt-get install docker.io docker-compose` (or equivalent)
   - macOS: Docker Desktop

2. **Discord Bot Token and Client ID**
   - Create a bot at [Discord Developer Portal](https://discord.com/developers/applications)
   - Enable required intents (SERVER MEMBERS INTENT, MESSAGE CONTENT INTENT)
   - Copy the bot token and client ID

## Local Deployment

### Step 1: Prepare Environment

1. Clone or download the project:
```bash
git clone <repository-url>
cd ccbotted
```

2. Create `.env` file:
```bash
# Copy the example (if it exists) or create manually
cp .env.example .env
```

3. Edit `.env` file with your credentials:
```env
# Discord Bot Configuration
DISCORD_TOKEN=your_discord_bot_token_here
CLIENT_ID=your_discord_client_id_here

# PostgreSQL Database Configuration
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=ccbotted
POSTGRES_PASSWORD=your_secure_password_here
POSTGRES_DB=ccbotted_db
```

### Step 2: Deploy

1. Build and start services:
```bash
docker-compose up -d
```

2. Check logs to verify everything is running:
```bash
docker-compose logs -f bot
```

3. You should see:
   - "Database connection established successfully"
   - "Logged in as YourBot#1234!"
   - "Successfully reloaded application (/) commands."

## Server/VPS Deployment

### Option 1: Direct Docker Compose

1. **SSH into your server**:
```bash
ssh user@your-server-ip
```

2. **Install Docker and Docker Compose** (if not installed):
```bash
# Ubuntu/Debian
sudo apt-get update
sudo apt-get install docker.io docker-compose
sudo systemctl start docker
sudo systemctl enable docker

# Add your user to docker group (optional, to avoid sudo)
sudo usermod -aG docker $USER
```

3. **Transfer files to server**:
```bash
# From your local machine
scp -r ccbotted/ user@your-server-ip:/path/to/destination/
```

4. **On the server, navigate to project directory**:
```bash
cd /path/to/ccbotted
```

5. **Create `.env` file** (same as local deployment)

6. **Deploy**:
```bash
docker-compose up -d
```

7. **Set up auto-restart** (optional):
   - Docker Compose already has `restart: unless-stopped` configured
   - For system-level restart, create a systemd service (see below)

### Option 2: Systemd Service (Recommended for Production)

Create a systemd service for better process management:

1. Create service file:
```bash
sudo nano /etc/systemd/system/ccbotted.service
```

2. Add this content:
```ini
[Unit]
Description=CCBotted Discord Bot
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/path/to/ccbotted
ExecStart=/usr/bin/docker-compose up -d
ExecStop=/usr/bin/docker-compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
```

3. Enable and start:
```bash
sudo systemctl daemon-reload
sudo systemctl enable ccbotted
sudo systemctl start ccbotted
```

## Cloud Deployment Options

### DigitalOcean / Linode / Vultr

1. Create a Droplet/Instance (Ubuntu 22.04 recommended)
2. Follow "Server/VPS Deployment" steps above
3. Configure firewall:
```bash
sudo ufw allow 22/tcp  # SSH
sudo ufw enable
```

### AWS / Google Cloud / Azure

1. Create a VM instance
2. Install Docker and Docker Compose
3. Follow "Server/VPS Deployment" steps
4. Configure security groups/firewall rules (only allow SSH)

### Railway / Render / Fly.io

These platforms support Docker Compose:

1. **Railway**:
   - Connect your GitHub repo
   - Add environment variables in dashboard
   - Railway will detect `docker-compose.yml` and deploy

2. **Render**:
   - Create a new "Web Service"
   - Connect your repo
   - Set build command: `docker-compose up -d`
   - Add environment variables

3. **Fly.io**:
   - Install flyctl: `curl -L https://fly.io/install.sh | sh`
   - Run: `fly launch`
   - Follow prompts

## Post-Deployment

### Verify Deployment

1. **Check container status**:
```bash
docker-compose ps
```

2. **View logs**:
```bash
# All services
docker-compose logs -f

# Bot only
docker-compose logs -f bot

# PostgreSQL only
docker-compose logs -f postgres
```

3. **Test the bot**:
   - Invite bot to your Discord server
   - Try `/verify` command
   - Check if bot responds

### Common Commands

```bash
# Stop services
docker-compose down

# Stop and remove volumes (WARNING: deletes database)
docker-compose down -v

# Restart bot only
docker-compose restart bot

# Rebuild and restart (after code changes)
docker-compose up -d --build

# View real-time logs
docker-compose logs -f bot

# Execute command in bot container
docker-compose exec bot sh
```

## Updating the Bot

1. **Pull latest changes**:
```bash
git pull
```

2. **Rebuild and restart**:
```bash
docker-compose up -d --build
```

3. **Check logs**:
```bash
docker-compose logs -f bot
```

## Troubleshooting

### Bot won't start
- Check `.env` file has correct values
- Verify Discord token is valid
- Check logs: `docker-compose logs bot`

### Database connection errors
- Ensure PostgreSQL container is running: `docker-compose ps`
- Check database credentials in `.env`
- Verify health check: `docker-compose logs postgres`

### Port conflicts
- Change `POSTGRES_PORT` in `.env` if 5432 is already in use
- Update `docker-compose.yml` port mapping accordingly

### Permission errors
- On Linux, ensure user is in docker group: `sudo usermod -aG docker $USER`
- Log out and back in after adding to docker group

## Security Best Practices

1. **Use strong passwords** for PostgreSQL
2. **Don't commit `.env` file** to version control
3. **Restrict database access** - only expose PostgreSQL port if necessary
4. **Keep Docker updated**: `sudo apt-get update && sudo apt-get upgrade docker.io`
5. **Regular backups** of PostgreSQL volume:
```bash
docker-compose exec postgres pg_dump -U ccbotted ccbotted_db > backup.sql
```

## Backup and Restore

### Backup Database
```bash
docker-compose exec postgres pg_dump -U ccbotted ccbotted_db > backup_$(date +%Y%m%d).sql
```

### Restore Database
```bash
docker-compose exec -T postgres psql -U ccbotted ccbotted_db < backup_20240101.sql
```

## Monitoring

### Health Checks
- PostgreSQL has built-in health check
- Monitor bot logs for errors
- Set up log rotation if needed

### Resource Usage
```bash
# Check resource usage
docker stats

# Check disk usage
docker system df
```

