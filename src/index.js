import { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } from 'discord.js';
import dotenv from 'dotenv';
import { initDatabase } from './database.js';
import { handleVerify, handleVerifyWithSchool, handleVerifierVerify, handleSchoolConfirmation } from './commands/verify.js';
import { handleVouch } from './commands/vouch.js';
import { searchSchools } from './database.js';
import { getGuildFromInteraction } from './utils.js';

dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// Initialize database
const pool = initDatabase();

// Test database connection
pool.query('SELECT NOW()')
  .then(() => {
    console.log('Database connection established successfully');
  })
  .catch((error) => {
    console.error('Database connection failed:', error);
    console.error('Make sure PostgreSQL is running and credentials are correct');
  });

// Register slash commands
const commands = [
  new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Verify yourself or verify another user (verifiers only)')
    .addStringOption(option =>
      option
        .setName('school_district')
        .setDescription('Your school district name')
        .setAutocomplete(true)
        .setRequired(false)
    )
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('User to verify (verifiers only)')
        .setRequired(false)
    )
    .addStringOption(option =>
      option
        .setName('school_district_name')
        .setDescription('School district name for user verification (verifiers only)')
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName('vouch')
    .setDescription('Vouch for a user from your school district')
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('User to vouch for')
        .setRequired(true)
    ),
];

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('Started refreshing application (/) commands.');

    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands },
    );

    console.log('Successfully reloaded application (/) commands.');
  } catch (error) {
    console.error(error);
  }
})();

client.on('ready', () => {
  console.log(`Logged in as ${client.user.tag}!`);
});

client.on('interactionCreate', async interaction => {
  if (interaction.isAutocomplete()) {
    if (interaction.commandName === 'verify') {
      try {
        // Autocomplete can work from DMs, but we still need guild for the actual command
        const focused = interaction.options.getFocused(true);
        if (focused.name === 'school_district') {
          const query = focused.value;
          if (query.length < 2) {
            return await interaction.respond([]);
          }
          const schools = await searchSchools(query);
          return await interaction.respond(
            schools.map(school => ({
              name: school.name,
              value: school.name,
            }))
          );
        }
        return await interaction.respond([]);
      } catch (error) {
        console.error('Error handling autocomplete:', error);
        try {
          await interaction.respond([]);
        } catch (respondError) {
          // Ignore if already responded
        }
      }
    }
  }

  if (interaction.isChatInputCommand()) {
    // Ensure interaction is from a guild
    if (!interaction.guildId || !interaction.member) {
      return interaction.reply({
        content: 'This command can only be used in a server.',
        ephemeral: true,
      });
    }

    try {
      // Get guild using helper function
      let guild;
      try {
        guild = await getGuildFromInteraction(interaction);
      } catch (error) {
        console.error('Error getting guild:', error);
        return await interaction.reply({
          content: 'Error accessing server information. Please try again or contact an administrator.',
          ephemeral: true,
        });
      }
      if (!guild) {
        return await interaction.reply({
          content: 'This command can only be used in a server.',
          ephemeral: true,
        });
      }

      if (interaction.commandName === 'verify') {
        const schoolName = interaction.options.getString('school_district');
        const targetUser = interaction.options.getUser('user');
        const verifierSchoolName = interaction.options.getString('school_district_name');

        // Check if user is a verifier
        let isVerifier = false;
        try {
          const member = interaction.member;
          const verifierRole = guild.roles.cache.find(role => role.name.toLowerCase() === 'verifier');
          isVerifier = verifierRole ? member.roles.cache.has(verifierRole.id) : false;
        } catch (error) {
          console.error('Error checking verifier role:', error);
          // Continue without verifier check if it fails
        }

        // Verifier verifying someone else
        if (isVerifier && targetUser && verifierSchoolName) {
          return await handleVerifierVerify(interaction, targetUser, verifierSchoolName);
        }

        // Regular user verification
        if (schoolName) {
          return await handleVerifyWithSchool(interaction, schoolName);
        } else {
          return await interaction.reply({
            content: 'Please provide a school name using the autocomplete or type it manually.',
            ephemeral: true,
          });
        }
      }

      if (interaction.commandName === 'vouch') {
        const targetUser = interaction.options.getUser('user');
        if (!targetUser) {
          return await interaction.reply({
            content: 'Please specify a user to vouch for.',
            ephemeral: true,
          });
        }
        return await handleVouch(interaction, targetUser);
      }
    } catch (error) {
      console.error('Error handling command:', error);
      
      // Try to reply with error message, but don't fail if interaction already replied
      if (!interaction.replied && !interaction.deferred) {
        try {
          await interaction.reply({
            content: 'An error occurred while processing your command. Please try again or contact an administrator.',
            ephemeral: true,
          });
        } catch (replyError) {
          console.error('Error replying to interaction:', replyError);
        }
      }
    }
  }

});

// Handle regular messages for yes/no confirmations
client.on('messageCreate', async message => {
  if (message.author.bot) return;
  if (!message.guild) return;

  const content = message.content.toLowerCase().trim();
  if (content === 'yes' || content === 'no') {
    const confirmed = content === 'yes';
    
    // Create a fake interaction-like object for the confirmation handler
    const fakeInteraction = {
      user: message.author,
      reply: async (options) => {
        return message.reply(typeof options === 'string' ? options : options.content);
      },
      isMessage: () => true,
      content: message.content,
    };

    try {
      await handleSchoolConfirmation(fakeInteraction, confirmed);
    } catch (error) {
      // Not a confirmation message, ignore
    }
  }
});

client.login(process.env.DISCORD_TOKEN);

