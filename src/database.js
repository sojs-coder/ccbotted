import pg from 'pg';
const { Pool } = pg;

let pool = null;

export function initDatabase() {
  pool = new Pool({
    host: process.env.POSTGRES_HOST || 'localhost',
    port: process.env.POSTGRES_PORT || 5432,
    user: process.env.POSTGRES_USER || 'ccbotted',
    password: process.env.POSTGRES_PASSWORD || 'ccbotted_password',
    database: process.env.POSTGRES_DB || 'ccbotted_db',
  });

  return pool;
}

export function getPool() {
  return pool;
}

export async function getSchoolByName(name) {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }
  const normalizedName = name.toLowerCase().trim();
  const result = await pool.query(
    'SELECT * FROM schools WHERE LOWER(name) = $1',
    [normalizedName]
  );
  return result.rows[0] || null;
}

export async function searchSchools(query) {
  const normalizedQuery = query.toLowerCase().trim();
  const result = await pool.query(
    'SELECT * FROM schools WHERE LOWER(name) LIKE $1 ORDER BY name LIMIT 25',
    [`%${normalizedQuery}%`]
  );
  return result.rows;
}

export async function createSchool(name, verifiedRoleId = null, verifiedChannelId = null, anonymousId = null) {
  const normalizedName = name.trim();
  const result = await pool.query(
    'INSERT INTO schools (name, verified_role_id, verified_channel_id, anonymous_id) VALUES ($1, $2, $3, $4) RETURNING *',
    [normalizedName, verifiedRoleId, verifiedChannelId, anonymousId]
  );
  return result.rows[0];
}

export async function updateSchoolAnonymousId(schoolId, anonymousId) {
  const result = await pool.query(
    'UPDATE schools SET anonymous_id = $1 WHERE id = $2 RETURNING *',
    [anonymousId, schoolId]
  );
  return result.rows[0];
}

export async function getUser(userId) {
  const result = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
  return result.rows[0] || null;
}

export async function createUser(userId) {
  const result = await pool.query(
    'INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING RETURNING *',
    [userId]
  );
  if (result.rows.length === 0) {
    return getUser(userId);
  }
  return result.rows[0];
}

export async function updateUserSchool(userId, schoolId, isVerified = true) {
  await pool.query(
    'UPDATE users SET school_id = $1, is_verified = $2, verified_at = CURRENT_TIMESTAMP WHERE id = $3',
    [schoolId, isVerified, userId]
  );
  // Update school member count
  await pool.query(
    'UPDATE schools SET num_members = (SELECT COUNT(*) FROM users WHERE school_id = $1 AND is_verified = true) WHERE id = $1',
    [schoolId]
  );
  return getUser(userId);
}

export async function canVouch(userId) {
  const user = await getUser(userId);
  return user && user.is_verified && user.school_id !== null;
}

export async function createVouch(voucherId, vouchesForId) {
  const result = await pool.query(
    'INSERT INTO vouches (voucher, vouches_for) VALUES ($1, $2) ON CONFLICT (voucher, vouches_for) DO NOTHING RETURNING *',
    [voucherId, vouchesForId]
  );
  return result.rows[0] || null;
}

export async function hasVouched(voucherId, vouchesForId) {
  const result = await pool.query(
    'SELECT * FROM vouches WHERE voucher = $1 AND vouches_for = $2',
    [voucherId, vouchesForId]
  );
  return result.rows.length > 0;
}

export async function getSchoolById(schoolId) {
  const result = await pool.query('SELECT * FROM schools WHERE id = $1', [schoolId]);
  return result.rows[0] || null;
}

export async function updateSchoolChannels(schoolId, verifiedRoleId, verifiedChannelId) {
  const result = await pool.query(
    'UPDATE schools SET verified_role_id = $1, verified_channel_id = $2 WHERE id = $3 RETURNING *',
    [verifiedRoleId, verifiedChannelId, schoolId]
  );
  return result.rows[0];
}

