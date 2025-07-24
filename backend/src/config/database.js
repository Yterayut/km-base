// config/database.js - PostgreSQL database configuration
const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'km_database',
    user: process.env.DB_USER || 'km_user',
    password: process.env.DB_PASSWORD || 'your_secure_password_here',
    max: 20, // maximum number of clients in the pool
    idleTimeoutMillis: 30000, // how long a client is allowed to remain idle
    connectionTimeoutMillis: 2000, // how long to wait for a connection
});

// Test database connection
pool.connect((err, client, release) => {
    if (err) {
        console.error('❌ Error acquiring client from pool:', err.stack);
        return;
    }
    console.log('✅ Database connected successfully');
    release();
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('🔄 Closing database pool...');
    pool.end(() => {
        console.log('✅ Database pool has ended');
        process.exit(0);
    });
});

module.exports = pool;
