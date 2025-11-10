import { generateSchoolId } from './utils.js';
import { getSchoolById, updateSchoolChannels, updateSchoolAnonymousId } from './database.js';

/**
 * Creates or gets the verified channels category
 */
export async function getOrCreateVerifiedCategory(guild) {
  const categoryName = 'Verified Channels';
  let category = guild.channels.cache.find(
    c => c.name === categoryName && c.type === 4 // Category channel type
  );

  if (!category) {
    category = await guild.channels.create({
      name: categoryName,
      type: 4, // Category
    });
  }

  return category;
}

/**
 * Creates or gets the overall verified channel
 */
export async function getOrCreateOverallVerifiedChannel(guild, category) {
  const channelName = 'verified';
  let channel = guild.channels.cache.find(
    c => c.name === channelName && c.parentId === category.id
  );

  if (!channel) {
    channel = await guild.channels.create({
      name: channelName,
      type: 0, // Text channel
      parent: category.id,
    });
  }

  return channel;
}

/**
 * Creates or gets a school's verified role
 */
export async function getOrCreateSchoolRole(guild, anonymousId) {
  const roleName = `verified-${anonymousId}`;
  let role = guild.roles.cache.find(r => r.name === roleName);

  if (!role) {
    role = await guild.roles.create({
      name: roleName,
      mentionable: true,
    });
  }

  return role;
}

/**
 * Creates or gets a school's verified channel
 */
export async function getOrCreateSchoolChannel(guild, category, anonymousId, schoolRole, districtName) {
  const channelName = `verified-${anonymousId}`;
  let channel = guild.channels.cache.find(
    c => c.name === channelName && c.parentId === category.id
  );
  let isNewChannel = false;

  if (!channel) {
    isNewChannel = true;
    // Create private channel - only accessible to school role
    // First, ensure @everyone can't see the channel
    channel = await guild.channels.create({
      name: channelName,
      type: 0, // Text channel
      parent: category.id,
      topic: `Verified members of ${districtName}`,
      permissionOverwrites: [
        {
          id: guild.id, // @everyone role (guild.id is the @everyone role ID)
          deny: ['ViewChannel'], // Explicitly deny viewing
        },
        {
          id: schoolRole.id,
          allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'], // Allow school role to see and use channel
        },
      ],
    });
  } else {
    // Update channel topic/description if it doesn't match
    if (channel.topic !== `Verified members of ${districtName}`) {
      await channel.setTopic(`Verified members of ${districtName}`);
    }
    // Update existing channel permissions to ensure it's private
    // Explicitly deny @everyone from viewing (guild.id is the @everyone role ID)
    await channel.permissionOverwrites.edit(guild.id, {
      ViewChannel: false, // Hide from @everyone
    });
    
    if (schoolRole) {
      await channel.permissionOverwrites.edit(schoolRole.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
    }
    
    // Remove any other permission overwrites that might allow access
    // (except for the school role and bot/admin roles)
    const overwrites = channel.permissionOverwrites.cache;
    for (const [id, overwrite] of overwrites) {
      // Skip @everyone (guild.id), school role, and bot/admin roles
      if (id === guild.id || id === schoolRole.id) {
        continue;
      }
      // If it's a role and allows ViewChannel, remove it (unless it's a bot or admin)
      if (overwrite.type === 0 && overwrite.allow.has('ViewChannel')) {
        const role = guild.roles.cache.get(id);
        if (role && !role.permissions.has('Administrator')) {
          await channel.permissionOverwrites.delete(id);
        }
      }
    }
  }

  // Send welcome message if this is a new channel
  if (isNewChannel && districtName) {
    try {
      const welcomeMessage = await channel.send(
        `Welcome to channel for members of the **${districtName}** school district. Here you can discuss how to vouch for people, it is recommended that you know a person personally before you vouch for them. Video calls are the most secure, then voice calls, then ID photos/photos. Photos and ID photos can easily be faked. If on VC, ask questions that an admin would have to think about- for example: 'What is your schedule'. Students know this by heart but admin would be unsure.`
      );
      // Pin the welcome message
      await welcomeMessage.pin();
    } catch (error) {
      console.error('Error sending or pinning welcome message to channel:', error);
    }
  }

  return channel;
}

/**
 * Creates or gets the verified role
 */
export async function getOrCreateVerifiedRole(guild) {
  const roleName = 'verified';
  let role = guild.roles.cache.find(r => r.name === roleName);
  
  if (!role) {
    // Create the verified role if it doesn't exist
    role = await guild.roles.create({
      name: roleName,
      mentionable: false,
    });
  }
  
  return role;
}

/**
 * Creates or gets the verifier role
 */
export async function getOrCreateVerifierRole(guild) {
  const roleName = 'verifier';
  let role = guild.roles.cache.find(r => r.name === roleName);
  
  if (!role) {
    // Create the verifier role if it doesn't exist
    role = await guild.roles.create({
      name: roleName,
      mentionable: true,
    });
  }
  
  return role;
}

/**
 * Sets up channels and roles for a school and adds user to them
 */
export async function setupSchoolChannelsAndAddUser(guild, user, school) {
  const category = await getOrCreateVerifiedCategory(guild);
  const overallChannel = await getOrCreateOverallVerifiedChannel(guild, category);
  
  let schoolRole = null;
  let schoolChannel = null;
  let verifiedRole = null;
  let verifierRole = null;

  // Generate or get anonymous ID for school
  let anonymousId = school.anonymous_id;
  if (!anonymousId) {
    anonymousId = generateSchoolId();
    // Ensure uniqueness
    const { getPool } = await import('./database.js');
    const pool = getPool();
    let exists = true;
    while (exists) {
      const check = await pool.query('SELECT id FROM schools WHERE anonymous_id = $1', [anonymousId]);
      if (check.rows.length === 0) {
        exists = false;
      } else {
        anonymousId = generateSchoolId();
      }
    }
    await updateSchoolAnonymousId(school.id, anonymousId);
    school.anonymous_id = anonymousId;
  }

  // Get or create verified and verifier roles (always needed)
  verifiedRole = await getOrCreateVerifiedRole(guild);
  verifierRole = await getOrCreateVerifierRole(guild);

  // If school doesn't have role/channel IDs, create them
  if (!school.verified_role_id || !school.verified_channel_id) {
    schoolRole = await getOrCreateSchoolRole(guild, anonymousId);
    // Create channel with school role for permissions and district name for description
    schoolChannel = await getOrCreateSchoolChannel(guild, category, anonymousId, schoolRole, school.name);
    // Update database with new IDs
    await updateSchoolChannels(school.id, schoolRole.id, schoolChannel.id);
    school.verified_role_id = schoolRole.id;
    school.verified_channel_id = schoolChannel.id;
  } else {
    schoolRole = await guild.roles.fetch(school.verified_role_id);
    schoolChannel = await guild.channels.fetch(school.verified_channel_id);
    // Update existing channel topic and permissions
    if (schoolChannel && schoolRole) {
      // Update channel topic/description
      if (schoolChannel.topic !== `Verified members of ${school.name}`) {
        await schoolChannel.setTopic(`Verified members of ${school.name}`);
      }
      // Update permissions to ensure privacy (guild.id is the @everyone role ID)
      await schoolChannel.permissionOverwrites.edit(guild.id, {
        ViewChannel: false, // Hide from @everyone
      });
      await schoolChannel.permissionOverwrites.edit(schoolRole.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
    }
  }

  // Add user to verified and school-specific roles (NOT verifier - that's only for admins)
  const member = await guild.members.fetch(user.id);
  
  // Collect roles to add: verified and school role (filter out any null values)
  const rolesToAdd = [schoolRole, verifiedRole].filter(role => role !== null);
  
  if (rolesToAdd.length > 0) {
    await member.roles.add(rolesToAdd);
  }
  
  // Ensure user can see the overall verified channel
  await overallChannel.permissionOverwrites.edit(member, {
    ViewChannel: true,
  });
  
  // Note: User doesn't need individual permission overwrite for school channel
  // because they now have the school role which grants access

  return { schoolRole, schoolChannel, overallChannel };
}

