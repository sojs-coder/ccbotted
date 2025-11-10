import {
  canVouch,
  createVouch,
  hasVouched,
  getUser,
  getSchoolById,
  updateUserSchool,
  createUser,
} from '../database.js';
import { setupSchoolChannelsAndAddUser } from '../channelManager.js';
import { getGuildFromInteraction } from '../utils.js';

export async function handleVouch(interaction, targetUser) {
  const voucherId = interaction.user.id;
  const vouchesForId = targetUser.id;

  // Check if voucher can vouch
  const canVouchUser = await canVouch(voucherId);
  if (!canVouchUser) {
    return interaction.reply({
      content: 'You must be verified before you can vouch for others.',
      ephemeral: true,
    });
  }

  // Can't vouch for yourself
  if (voucherId === vouchesForId) {
    return interaction.reply({
      content: 'You cannot vouch for yourself!',
      ephemeral: true,
    });
  }

  // Check if already vouched
  const alreadyVouched = await hasVouched(voucherId, vouchesForId);
  if (alreadyVouched) {
    return interaction.reply({
      content: `You have already vouched for ${targetUser}.`,
      ephemeral: true,
    });
  }

  // Get voucher's school
  const voucher = await getUser(voucherId);
  const school = await getSchoolById(voucher.school_id);

  if (!school) {
    return interaction.reply({
      content: 'Error: You are not associated with a school district.',
      ephemeral: true,
    });
  }

  // Create vouch
  const vouch = await createVouch(voucherId, vouchesForId);
  if (!vouch) {
    return interaction.reply({
      content: 'Failed to create vouch. You may have already vouched for this user.',
      ephemeral: true,
    });
  }

  // Get the user being vouched for
  let vouchedUser = await getUser(vouchesForId);
  if (!vouchedUser) {
    // Create user if they don't exist
    vouchedUser = await createUser(vouchesForId);
  }

  // Check if user is already verified
  if (vouchedUser.is_verified && vouchedUser.school_id === school.id) {
    return interaction.reply({
      content: `${targetUser} is already verified for ${school.name} district!`,
      ephemeral: true,
    });
  }

  // Update user's school and verify them
  await updateUserSchool(vouchesForId, school.id, true);

  // Setup channels and add user
  try {
    // Get guild using helper function
    let guild;
    try {
      guild = await getGuildFromInteraction(interaction);
    } catch (error) {
      console.error('Error getting guild in vouch:', error);
      return interaction.reply({
        content: `✅ You have vouched for ${targetUser}! However, there was an error accessing server information. Please contact an administrator.`,
      });
    }
    if (!guild) {
      return interaction.reply({
        content: 'Error: Could not access server information.',
        ephemeral: true,
      });
    }
    await setupSchoolChannelsAndAddUser(guild, vouchedUser, school);

    return interaction.reply({
      content: `✅ You have vouched for ${targetUser}! They have been verified and added to ${school.name} district.`,
    });
  } catch (error) {
    console.error('Error setting up channels after vouch:', error);
    return interaction.reply({
      content: `✅ You have vouched for ${targetUser}! However, there was an error setting up channels. Please contact an administrator.`,
    });
  }
}

