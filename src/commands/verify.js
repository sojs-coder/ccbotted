import {
  getSchoolByName,
  searchSchools,
  createSchool,
  getUser,
  createUser,
  updateUserSchool,
  getSchoolById,
} from '../database.js';
import { normalizeSchoolName, findSimilarSchool as findSimilar, getGuildFromInteraction } from '../utils.js';
import { setupSchoolChannelsAndAddUser } from '../channelManager.js';

// Store pending verifications for users who need to confirm school name
const pendingVerifications = new Map();

export async function handleVerify(interaction, isVerifier = false, targetUser = null, schoolName = null) {
  const userId = targetUser ? targetUser.id : interaction.user.id;
  const user = await getUser(userId) || await createUser(userId);

  // If verifier is verifying someone else
  if (isVerifier && targetUser && schoolName) {
    return handleVerifierVerify(interaction, targetUser, schoolName);
  }

  // Regular user verification flow
  if (user.is_verified) {
    return interaction.reply({
      content: 'You are already verified!',
      ephemeral: true,
    });
  }

  // Check if user is waiting for school confirmation
  const pending = pendingVerifications.get(userId);
  if (pending && interaction.isAutocomplete()) {
    // Handle autocomplete
      const focused = interaction.options.getFocused(true);
      if (focused.name === 'school_district') {
      const query = focused.value;
      if (query.length < 2) {
        return interaction.respond([]);
      }
      const schools = await searchSchools(query);
      return interaction.respond(
        schools.map(school => ({
          name: school.name,
          value: school.name,
        }))
      );
    }
    return interaction.respond([]);
  }

  // Show school selection modal or autocomplete
  if (interaction.isChatInputCommand()) {
    // For now, we'll use a string option with autocomplete
    // Discord.js handles autocomplete automatically if we set it up
    return interaction.reply({
      content: 'Please use the `/verify` command and select your school district from the autocomplete options, or type your school district name.',
      ephemeral: true,
    });
  }
}

export async function handleVerifyWithSchool(interaction, schoolName) {
  const userId = interaction.user.id;
  const user = await getUser(userId) || await createUser(userId);

  // Check if user is already verified (might have been vouched before running /verify)
  if (user.is_verified && user.school_id) {
    // Get guild to check roles
    let guild;
    try {
      guild = await getGuildFromInteraction(interaction);
      if (guild) {
        const member = await guild.members.fetch(userId).catch(() => null);
        if (member) {
          const school = await getSchoolById(user.school_id);
          if (school) {
            const schoolRole = school.verified_role_id 
              ? await guild.roles.fetch(school.verified_role_id).catch(() => null)
              : null;
            // Check if user already has the school role
            if (schoolRole && member.roles.cache.has(schoolRole.id)) {
              return interaction.reply({
                content: 'You are already verified!',
                ephemeral: true,
              });
            }
          }
        }
      }
    } catch (error) {
      console.error('Error checking verification status:', error);
    }
    
    // If user is verified in DB but doesn't have roles, set them up
    if (user.is_verified && user.school_id) {
      const school = await getSchoolById(user.school_id);
      if (school) {
        try {
          guild = await getGuildFromInteraction(interaction);
          if (guild) {
            await setupSchoolChannelsAndAddUser(guild, user, school);
            return interaction.reply({
              content: 'You are already verified! Your roles have been updated.',
              ephemeral: true,
            });
          }
        } catch (error) {
          console.error('Error setting up roles for already verified user:', error);
        }
      }
    }
    
    return interaction.reply({
      content: 'You are already verified!',
      ephemeral: true,
    });
  }

  const normalizedName = normalizeSchoolName(schoolName);
  let school = await getSchoolByName(normalizedName);

  if (!school) {
    // Check for similar schools
    const allSchools = await searchSchools(normalizedName);
    const similar = findSimilar(normalizedName, allSchools);

    if (similar) {
      // Ask user to confirm
      pendingVerifications.set(userId, {
        schoolName: schoolName,
        similarSchool: similar,
      });

      return interaction.reply({
        content: `Did you mean "${similar.name}"?\nReply with **yes** to confirm or **no** to create a new school district called "${schoolName}"`,
        ephemeral: true,
      });
    }

    // School doesn't exist - ping @verifier in verifier channel
    // Get guild using helper function
    let guild;
    try {
      guild = await getGuildFromInteraction(interaction);
    } catch (error) {
      console.error('Error getting guild in verify:', error);
      return interaction.reply({
        content: 'Error accessing server information. Please try again.',
        ephemeral: true,
      });
    }
    if (!guild) {
      return interaction.reply({
        content: 'This command can only be used in a server.',
        ephemeral: true,
      });
    }
    
    const verifierRole = guild.roles.cache.find(
      r => r.name.toLowerCase() === 'verifier'
    );

    if (!verifierRole) {
      return interaction.reply({
        content: `The school district "${schoolName}" doesn't exist yet. Please contact a server administrator to set up verification.`,
        ephemeral: true,
      });
    }

    // Ping @verifier in the verifier channel
    const VERIFIER_CHANNEL_ID = '1437248354026262650';
    try {
      const verifierChannel = await guild.channels.fetch(VERIFIER_CHANNEL_ID);
      if (verifierChannel) {
        await verifierChannel.send({
          content: `${verifierRole}, a new school district verification request: **${schoolName}**\nUser: <@${userId}>\nPlease use \`/verify user:@${interaction.user.username} school_name:${schoolName}\` to verify this user and create the school district.`,
          allowedMentions: { roles: [verifierRole.id] },
        });
        return interaction.reply({
          content: `The school district "${schoolName}" doesn't exist yet. A verifier has been notified and will verify you shortly.`,
          ephemeral: true,
        });
      }
    } catch (error) {
      console.error('Error sending message to verifier channel:', error);
    }

    return interaction.reply({
      content: `The school district "${schoolName}" doesn't exist yet. A verifier will be notified to verify you.`,
      ephemeral: true,
    });
  }

  // School exists - check if user is vouched
  const vouched = await checkIfVouched(userId, school.id);
  
  if (!vouched) {
    // Get guild using helper function
    let guild;
    try {
      guild = await getGuildFromInteraction(interaction);
    } catch (error) {
      console.error('Error getting guild in verify (vouch check):', error);
      return interaction.reply({
        content: 'Error accessing server information. Please try again.',
        ephemeral: true,
      });
    }
    if (!guild) {
      return interaction.reply({
        content: 'This command can only be used in a server.',
        ephemeral: true,
      });
    }
    
    // Get school channel and role
    let schoolRole = null;
    let schoolChannel = null;
    
    if (school.verified_role_id) {
      schoolRole = await guild.roles.fetch(school.verified_role_id).catch(() => null);
    } else if (school.anonymous_id) {
      // Try to find role by name pattern
      const roleName = `verified-${school.anonymous_id}`;
      schoolRole = guild.roles.cache.find(r => r.name === roleName);
    }

    if (school.verified_channel_id) {
      schoolChannel = await guild.channels.fetch(school.verified_channel_id).catch(() => null);
    } else if (school.anonymous_id) {
      // Try to find channel by name pattern
      const channelName = `verified-${school.anonymous_id}`;
      schoolChannel = guild.channels.cache.find(c => c.name === channelName);
    }

    // Reply to user first
    await interaction.reply({
      content: `Your verification request has been sent to ${school.name} district members. Please wait for someone to vouch for you.`,
      ephemeral: true,
    });

    // Ping school role in school channel
    if (schoolRole && schoolChannel) {
      try {
        await schoolChannel.send({
          content: `${schoolRole}, please vouch for <@${userId}> using \`/vouch @${interaction.user.username}\``,
          allowedMentions: { roles: [schoolRole.id] },
        });
      } catch (error) {
        console.error('Error sending message to school channel:', error);
        // Fallback: try to ping in the interaction channel
        await interaction.followUp({
          content: `${schoolRole}, please vouch for <@${userId}> using \`/vouch @${interaction.user.username}\``,
          allowedMentions: { roles: [schoolRole.id] },
        });
      }
    } else {
      // Fallback if channel/role not found
      if (schoolRole) {
        await interaction.followUp({
          content: `${schoolRole}, please vouch for <@${userId}> using \`/vouch @${interaction.user.username}\``,
          allowedMentions: { roles: [schoolRole.id] },
        });
      }
    }
    
    return;
  }

  // User is vouched - complete verification
  return completeVerification(interaction, user, school);
}

export async function handleVerifierVerify(interaction, targetUser, schoolName) {
  const userId = targetUser.id;
  const user = await getUser(userId) || await createUser(userId);

  if (user.is_verified) {
    return interaction.reply({
      content: `${targetUser} is already verified!`,
      ephemeral: true,
    });
  }

  const normalizedName = normalizeSchoolName(schoolName);
  let school = await getSchoolByName(normalizedName);

  if (!school) {
    // Check for similar schools
    const allSchools = await searchSchools(normalizedName);
    const similar = findSimilar(normalizedName, allSchools);

    if (similar) {
      // Ask verifier to confirm
      pendingVerifications.set(`verifier_${interaction.user.id}`, {
        targetUser: targetUser,
        schoolName: schoolName,
        similarSchool: similar,
      });

      return interaction.reply({
        content: `Did you mean "${similar.name}"?\nReply with **yes** to use that school or **no** to create a new school called "${schoolName}"`,
        ephemeral: true,
      });
    }

    // Create new school
    school = await createSchool(schoolName);
  }

  // Verifier can directly verify - no vouch needed
  return completeVerification(interaction, user, school, false);
}

export async function handleSchoolConfirmation(interaction, confirmed) {
  const userId = interaction.user.id;
  const pending = pendingVerifications.get(userId) || 
                  pendingVerifications.get(`verifier_${interaction.user.id}`);

  if (!pending) {
    return interaction.reply({
      content: 'No pending verification found.',
      ephemeral: true,
    });
  }

  pendingVerifications.delete(userId);
  pendingVerifications.delete(`verifier_${interaction.user.id}`);

  if (confirmed) {
    // Use the similar school
    const user = await getUser(pending.targetUser ? pending.targetUser.id : userId) || 
                 await createUser(pending.targetUser ? pending.targetUser.id : userId);
    return completeVerification(
      interaction, 
      user, 
      pending.similarSchool, 
      !pending.targetUser // If verifier, skip vouch check
    );
  } else {
    // Create new school
    const school = await createSchool(pending.schoolName);
    const user = await getUser(pending.targetUser ? pending.targetUser.id : userId) || 
                 await createUser(pending.targetUser ? pending.targetUser.id : userId);
    return completeVerification(
      interaction, 
      user, 
      school, 
      !pending.targetUser // If verifier, skip vouch check
    );
  }
}

async function checkIfVouched(userId, schoolId) {
  // Check if any verified member of the school has vouched for this user
  const { getPool } = await import('../database.js');
  const pool = getPool();
  const result = await pool.query(
    `SELECT v.* FROM vouches v
     JOIN users u ON v.voucher = u.id
     WHERE v.vouches_for = $1 AND u.school_id = $2 AND u.is_verified = true`,
    [userId, schoolId]
  );
  return result.rows.length > 0;
}

async function completeVerification(interaction, user, school, checkVouch = true) {
  if (checkVouch) {
    const vouched = await checkIfVouched(user.id, school.id);
    if (!vouched) {
      return interaction.reply({
        content: 'You still need to be vouched for by a verified member of your school.',
        ephemeral: true,
      });
    }
  }

  // Update user
  await updateUserSchool(user.id, school.id, true);

  // Setup channels and add user
  try {
    // Get guild using helper function
    let guild;
    try {
      guild = await getGuildFromInteraction(interaction);
    } catch (error) {
      console.error('Error getting guild in completeVerification:', error);
      return interaction.reply({
        content: 'Verification completed, but there was an error accessing server information. Please contact an administrator.',
        ephemeral: true,
      });
    }
    if (!guild) {
      return interaction.reply({
        content: 'Error: Could not access server information.',
        ephemeral: true,
      });
    }
    const { schoolRole, schoolChannel, overallChannel } = 
      await setupSchoolChannelsAndAddUser(guild, user, school);

    return interaction.reply({
      content: `✅ Verification complete! You've been added to ${school.name} district and granted access to verified channels.`,
      ephemeral: true,
    });
  } catch (error) {
    console.error('Error setting up channels:', error);
    return interaction.reply({
      content: 'Verification completed, but there was an error setting up channels. Please contact an administrator.',
      ephemeral: true,
    });
  }
}

