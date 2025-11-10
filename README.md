# CCBotted - Discord Verification Bot

A Discord bot for managing server verification through school-based vouching system.

## Features

- **School-based Verification**: Users verify by selecting their school
- **Autocomplete**: School names autocomplete from existing schools in the database
- **Vouching System**: Verified members can vouch for new users from their school
- **Verifier Role**: Special role for manually verifying users and creating new schools
- **Channel Management**: Automatically creates and manages verified channels per school
- **PostgreSQL Database**: Stores users, schools, and vouches

## Setup

### Prerequisites

- Docker and Docker Compose (recommended)
- OR Node.js 18+ if running locally
- Discord Bot Token and Client ID

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd ccbotted
```

2. Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```

3. Update `.env` with your Discord bot token and client ID:
   - Get your bot token from [Discord Developer Portal](https://discord.com/developers/applications)
   - Get your Client ID from the same portal

4. Start both PostgreSQL and the bot using Docker Compose:
```bash
docker-compose up -d
```

The bot will automatically wait for PostgreSQL to be ready before starting.

### Docker Management

View logs:
```bash
# All services
docker-compose logs -f

# Bot only
docker-compose logs -f bot

# PostgreSQL only
docker-compose logs -f postgres
```

Stop services:
```bash
docker-compose down
```

Stop and remove volumes (clears database):
```bash
docker-compose down -v
```

Restart the bot:
```bash
docker-compose restart bot
```

### Running without Docker

If you prefer to run locally without Docker:

1. Install dependencies:
```bash
npm install
```

2. Start PostgreSQL with Docker:
```bash
docker-compose up -d postgres
```

3. Start the bot:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

## Commands

### `/verify [school]`
- Regular users: Select your school to start verification
- Verifiers: Use `/verify user:@user school_name:School Name` to verify someone directly

### `/vouch user:@user`
- Vouch for a user from your school (must be verified first)

## Database Schema

- **users**: Stores Discord user IDs, school associations, and verification status
- **schools**: Stores school names, member counts, and associated role/channel IDs
- **vouches**: Stores vouch relationships between users

## Workflow

1. User runs `/verify` and selects their school
2. If school exists, the bot pings verified members to vouch
3. A verified member runs `/vouch @user` to vouch for them
4. Once vouched, the user is verified and added to school channels
5. If school doesn't exist, user is directed to DM @verifier role
6. Verifier video calls user, then verifies them with `/verify @user School Name`

## Configuration

- Create a role named "verifier" in your Discord server for manual verification
- The bot will automatically create a "Verified Channels" category
- Each school gets a `verified-{schoolId}` role and channel

## Deployment

For detailed deployment instructions, see [DEPLOYMENT.md](DEPLOYMENT.md).

Quick start:
```bash
# 1. Create .env file with your Discord token and client ID
# 2. Run:
docker-compose up -d
```

## License

ISC

