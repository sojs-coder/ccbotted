-- Create tables for the verification bot

CREATE TABLE IF NOT EXISTS schools (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    num_members INTEGER DEFAULT 0,
    anonymous_id VARCHAR(8) UNIQUE, -- Anonymous identifier like "SDFRREFV"
    verified_role_id VARCHAR(255),
    verified_channel_id VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(255) PRIMARY KEY, -- Discord user ID
    school_id INTEGER REFERENCES schools(id) ON DELETE SET NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vouches (
    id SERIAL PRIMARY KEY,
    voucher VARCHAR(255) NOT NULL, -- Discord user ID of person vouching
    vouches_for VARCHAR(255) NOT NULL, -- Discord user ID of person being vouched
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (voucher) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (vouches_for) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(voucher, vouches_for)
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_users_school_id ON users(school_id);
CREATE INDEX IF NOT EXISTS idx_users_is_verified ON users(is_verified);
CREATE INDEX IF NOT EXISTS idx_vouches_voucher ON vouches(voucher);
CREATE INDEX IF NOT EXISTS idx_vouches_vouches_for ON vouches(vouches_for);
CREATE INDEX IF NOT EXISTS idx_schools_name_lower ON schools(LOWER(name));

