// User registration and Google SSO routes
const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { generateToken } = require('../utils/auth');

const router = express.Router();

// Registration validation
const registerValidation = [
    body('username')
        .isLength({ min: 3, max: 50 })
        .matches(/^[a-zA-Z0-9_]+$/)
        .withMessage('Username must be 3-50 characters, letters, numbers, underscore only'),
    body('email')
        .isEmail()
        .normalizeEmail()
        .withMessage('Valid email required'),
    body('password')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters'),
    body('fullName')
        .isLength({ min: 2, max: 100 })
        .withMessage('Full name must be 2-100 characters')
];

// POST /api/auth/register - Register new user
router.post('/register', registerValidation, async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const { username, email, password, fullName } = req.body;

        // Check if user already exists
        const existingUser = await pool.query(
            'SELECT id FROM users WHERE username = $1 OR email = $2',
            [username, email]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({ 
                error: 'Username or email already exists' 
            });
        }

        // Hash password
        const saltRounds = 12;
        const passwordHash = await bcrypt.hash(password, saltRounds);

        // Create user
        const result = await pool.query(
            `INSERT INTO users (username, email, password_hash, full_name, role) 
             VALUES ($1, $2, $3, $4, 'user') 
             RETURNING id, username, email, full_name, role, created_at`,
            [username, email, passwordHash, fullName]
        );

        const user = result.rows[0];
        const token = generateToken(user);

        res.status(201).json({
            message: 'Registration successful',
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                fullName: user.full_name,
                role: user.role,
                createdAt: user.created_at
            }
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/auth/google - Google SSO login
router.post('/google', async (req, res) => {
    try {
        const { googleToken, email, name, picture } = req.body;

        if (!email || !name) {
            return res.status(400).json({ 
                error: 'Google email and name required' 
            });
        }

        // Check if user exists
        let user = await pool.query(
            'SELECT * FROM users WHERE email = $1',
            [email]
        );

        if (user.rows.length === 0) {
            // Create new user from Google data
            const username = email.split('@')[0] + '_' + Date.now();
            const result = await pool.query(
                `INSERT INTO users (username, email, full_name, role, google_id, avatar_url, email_verified) 
                 VALUES ($1, $2, $3, 'user', $4, $5, true) 
                 RETURNING *`,
                [username, email, name, googleToken, picture]
            );
            user = result;
        } else {
            // Update existing user with Google data
            await pool.query(
                `UPDATE users SET google_id = $1, avatar_url = $2, email_verified = true, last_login = NOW() 
                 WHERE email = $3`,
                [googleToken, picture, email]
            );
        }

        const userData = user.rows[0];
        const token = generateToken(userData);

        res.json({
            message: 'Google login successful',
            token,
            user: {
                id: userData.id,
                username: userData.username,
                email: userData.email,
                fullName: userData.full_name,
                role: userData.role,
                avatarUrl: userData.avatar_url,
                emailVerified: userData.email_verified
            }
        });

    } catch (error) {
        console.error('Google SSO error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
