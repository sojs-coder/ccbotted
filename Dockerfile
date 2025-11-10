FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package.json ./

# Install dependencies
RUN npm install

# Copy application code
COPY . .

# Expose port (not needed for Discord bot, but good practice)
EXPOSE 3000

# Start the bot
CMD ["npm", "start"]

