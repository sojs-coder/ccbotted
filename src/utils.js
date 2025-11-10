// Utility functions

export function generateSchoolId() {
  // Generate a random string like "SDFRREFV" for anonymous school roles
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function normalizeSchoolName(name) {
  return name.toLowerCase().trim();
}

export function findSimilarSchool(schoolName, schools) {
  const normalized = normalizeSchoolName(schoolName);
  // Simple similarity check - could be improved with fuzzy matching
  return schools.find(school => {
    const schoolNormalized = normalizeSchoolName(school.name);
    // Check if one contains the other or they're very similar
    return schoolNormalized.includes(normalized) || 
           normalized.includes(schoolNormalized) ||
           schoolNormalized === normalized;
  });
}

/**
 * Get guild from interaction using multiple fallback methods
 */
export async function getGuildFromInteraction(interaction) {
  // Method 1: Direct guild property
  if (interaction.guild) {
    return interaction.guild;
  }

  // Method 2: From member
  if (interaction.member?.guild) {
    return interaction.member.guild;
  }

  // Method 3: From channel
  if (interaction.channel?.guild) {
    return interaction.channel.guild;
  }

  // Method 4: Fetch from client cache
  if (interaction.guildId && interaction.client) {
    const cachedGuild = interaction.client.guilds.cache.get(interaction.guildId);
    if (cachedGuild) {
      return cachedGuild;
    }

    // Method 5: Fetch from API (last resort)
    try {
      return await interaction.client.guilds.fetch(interaction.guildId);
    } catch (error) {
      console.error('Failed to fetch guild:', {
        guildId: interaction.guildId,
        error: error.message,
        code: error.code,
      });
      throw error;
    }
  }

  return null;
}
