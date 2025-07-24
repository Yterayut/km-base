// routes/users.js - User management routes
const express = require('express');
const bcrypt = require('bcryptjs');
const { body, query, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Validation rules
const userValidation = [
    body('username')
        .optional()
        .isLength({ min: 3, max: 50 })
        .withMessage('Username must be between 3 and 50 characters')
        .matches(/^[a-zA-Z0-9_]+$/)
        .withMessage('Username can only contain letters, numbers, and underscores'),
    body('email')
        .optional()
        .isEmail()
        .withMessage('Please provide a valid email'),
    body('fullName')
        .optional()
        .isLength({ min: 2, max: 100 })
        .withMessage('Full name must be between 2 and 100 characters'),
    body('role')
        .optional()
        .isIn(['admin', 'editor', 'user'])
        .withMessage('Invalid role'),
    body('isActive')
        .optional()
        .isBoolean()
        .withMessage('isActive must be a boolean')
];

// GET /api/users - Get all users (admin only)
router.get('/', authenticateToken, requireAdmin, [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('role').optional().isIn(['admin', 'editor', 'user']).withMessage('Invalid role'),
    query('isActive').optional().isBoolean().withMessage('isActive must be a boolean'),
    query('search').optional().isLength({ min: 2, max: 100 }).withMessage('Search must be between 2 and 100 characters')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        // Build WHERE clause
        const conditions = [];
        const values = [];
        let paramCount = 1;

        if (req.query.role) {
            conditions.push(`role = ${paramCount}`);
            values.push(req.query.role);
            paramCount++;
        }

        if (req.query.isActive !== undefined) {
            conditions.push(`is_active = ${paramCount}`);
            values.push(req.query.isActive === 'true');
            paramCount++;
        }

        if (req.query.search) {
            conditions.push(`(username ILIKE ${paramCount} OR full_name ILIKE ${paramCount} OR email ILIKE ${paramCount})`);
            values.push(`%${req.query.search}%`);
            paramCount++;
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        // Get total count
        const countQuery = `SELECT COUNT(*) as total FROM users ${whereClause}`;
        const countResult = await pool.query(countQuery, values);
        const total = parseInt(countResult.rows[0].total);

        // Get users with article counts
        const query = `
            SELECT 
                u.*,
                COUNT(ka.id) as article_count,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_count
            FROM users u
            LEFT JOIN knowledge_articles ka ON u.id = ka.author_id
            ${whereClause}
            GROUP BY u.id
            ORDER BY u.created_at DESC
            LIMIT ${paramCount} OFFSET ${paramCount + 1}
        `;

        values.push(limit, offset);
        const result = await pool.query(query, values);

        const totalPages = Math.ceil(total / limit);

        res.json({
            users: result.rows.map(user => ({
                id: user.id,
                username: user.username,
                email: user.email,
                fullName: user.full_name,
                role: user.role,
                isActive: user.is_active,
                lastLogin: user.last_login,
                createdAt: user.created_at,
                updatedAt: user.updated_at,
                statistics: {
                    totalArticles: parseInt(user.article_count),
                    publishedArticles: parseInt(user.published_count)
                }
            })),
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: total,
                itemsPerPage: limit,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });

    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/users/:id - Get single user (admin only)
router.get('/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const userId = parseInt(req.params.id);
        
        if (isNaN(userId)) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        const result = await pool.query(
            `SELECT 
                u.*,
                COUNT(ka.id) as article_count,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_count,
                COUNT(CASE WHEN ka.status = 'draft' THEN 1 END) as draft_count
             FROM users u
             LEFT JOIN knowledge_articles ka ON u.id = ka.author_id
             WHERE u.id = $1
             GROUP BY u.id`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const user = result.rows[0];

        // Get recent articles by this user
        const recentArticles = await pool.query(
            `SELECT id, title, status, created_at, views_count, helpful_count
             FROM knowledge_articles 
             WHERE author_id = $1 
             ORDER BY created_at DESC 
             LIMIT 10`,
            [userId]
        );

        res.json({
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                fullName: user.full_name,
                role: user.role,
                isActive: user.is_active,
                lastLogin: user.last_login,
                createdAt: user.created_at,
                updatedAt: user.updated_at,
                statistics: {
                    totalArticles: parseInt(user.article_count),
                    publishedArticles: parseInt(user.published_count),
                    draftArticles: parseInt(user.draft_count)
                },
                recentArticles: recentArticles.rows.map(article => ({
                    id: article.id,
                    title: article.title,
                    status: article.status,
                    createdAt: article.created_at,
                    viewsCount: article.views_count,
                    helpfulCount: article.helpful_count
                }))
            }
        });

    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/users/:id - Update user (admin only)
router.put('/:id', authenticateToken, requireAdmin, userValidation, async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const userId = parseInt(req.params.id);
        
        if (isNaN(userId)) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        // Check if user exists
        const existingUser = await pool.query(
            'SELECT * FROM users WHERE id = $1',
            [userId]
        );

        if (existingUser.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const { username, email, fullName, role, isActive } = req.body;

        // Check if new username conflicts with another user
        if (username) {
            const usernameConflict = await pool.query(
                'SELECT id FROM users WHERE username = $1 AND id != $2',
                [username, userId]
            );

            if (usernameConflict.rows.length > 0) {
                return res.status(409).json({ error: 'Username already exists' });
            }
        }

        // Check if new email conflicts with another user
        if (email) {
            const emailConflict = await pool.query(
                'SELECT id FROM users WHERE email = $1 AND id != $2',
                [email, userId]
            );

            if (emailConflict.rows.length > 0) {
                return res.status(409).json({ error: 'Email already exists' });
            }
        }

        // Prevent admin from deactivating themselves
        if (isActive === false && userId === req.user.id) {
            return res.status(400).json({ error: 'You cannot deactivate your own account' });
        }

        // Build update query dynamically
        const updates = [];
        const values = [];
        let paramCount = 1;

        if (username !== undefined) {
            updates.push(`username = ${paramCount}`);
            values.push(username);
            paramCount++;
        }

        if (email !== undefined) {
            updates.push(`email = ${paramCount}`);
            values.push(email);
            paramCount++;
        }

        if (fullName !== undefined) {
            updates.push(`full_name = ${paramCount}`);
            values.push(fullName);
            paramCount++;
        }

        if (role !== undefined) {
            updates.push(`role = ${paramCount}`);
            values.push(role);
            paramCount++;
        }

        if (isActive !== undefined) {
            updates.push(`is_active = ${paramCount}`);
            values.push(isActive);
            paramCount++;
        }

        if (updates.length === 0) {
            return res.status(400).json({ error: 'No updates provided' });
        }

        values.push(userId);

        const result = await pool.query(
            `UPDATE users SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
             WHERE id = ${paramCount} 
             RETURNING id, username, email, full_name, role, is_active, updated_at`,
            values
        );

        const updatedUser = result.rows[0];

        res.json({
            message: 'User updated successfully',
            user: {
                id: updatedUser.id,
                username: updatedUser.username,
                email: updatedUser.email,
                fullName: updatedUser.full_name,
                role: updatedUser.role,
                isActive: updatedUser.is_active,
                updatedAt: updatedUser.updated_at
            }
        });

    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/users/:id/reset-password - Reset user password (admin only)
router.put('/:id/reset-password', authenticateToken, requireAdmin, [
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters long')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const userId = parseInt(req.params.id);
        const { newPassword } = req.body;
        
        if (isNaN(userId)) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        // Check if user exists
        const userResult = await pool.query(
            'SELECT id, username FROM users WHERE id = $1',
            [userId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Hash new password
        const saltRounds = 12;
        const passwordHash = await bcrypt.hash(newPassword, saltRounds);

        // Update password
        await pool.query(
            'UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [passwordHash, userId]
        );

        res.json({ message: 'Password reset successfully' });

    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// DELETE /api/users/:id - Delete user (admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const userId = parseInt(req.params.id);
        
        if (isNaN(userId)) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        // Prevent admin from deleting themselves
        if (userId === req.user.id) {
            return res.status(400).json({ error: 'You cannot delete your own account' });
        }

        // Check if user exists
        const existingUser = await pool.query(
            'SELECT * FROM users WHERE id = $1',
            [userId]
        );

        if (existingUser.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check if user has articles
        const articleCount = await pool.query(
            'SELECT COUNT(*) as count FROM knowledge_articles WHERE author_id = $1',
            [userId]
        );

        if (parseInt(articleCount.rows[0].count) > 0) {
            return res.status(409).json({ 
                error: 'Cannot delete user with articles. Transfer or delete articles first.',
                articlesCount: parseInt(articleCount.rows[0].count)
            });
        }

        // Delete user
        await pool.query('DELETE FROM users WHERE id = $1', [userId]);

        res.json({ message: 'User deleted successfully' });

    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
