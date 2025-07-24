const express = require('express');
const { authMiddleware: auth } = require('../middleware/auth');
const pool = require('../config/database');
const router = express.Router();

// Get notifications for authenticated user
router.get('/', auth, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const query = `
            SELECT 
                n.*
            FROM notifications n
            WHERE n.user_id = $1
            ORDER BY n.created_at DESC
            LIMIT 50
        `;
        
        const result = await pool.query(query, [userId]);
        
        res.json({
            success: true,
            notifications: result.rows
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการโหลดการแจ้งเตือน'
        });
    }
});

// Mark notification as read
router.put('/:id/read', auth, async (req, res) => {
    try {
        const notificationId = req.params.id;
        const userId = req.user.id;
        
        const query = `
            UPDATE notifications 
            SET is_read = true, read_at = NOW()
            WHERE id = $1 AND user_id = $2
            RETURNING *
        `;
        
        const result = await pool.query(query, [notificationId, userId]);
        
        if (result.rowCount === 0) {
            return res.status(404).json({
                success: false,
                message: 'ไม่พบการแจ้งเตือนหรือไม่มีสิทธิ์เข้าถึง'
            });
        }
        
        res.json({
            success: true,
            notification: result.rows[0]
        });
    } catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการอัพเดทสถานะ'
        });
    }
});

// Mark all notifications as read
router.put('/read-all', auth, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const query = `
            UPDATE notifications 
            SET is_read = true, read_at = NOW()
            WHERE user_id = $1 AND is_read = false
        `;
        
        const result = await pool.query(query, [userId]);
        
        res.json({
            success: true,
            updatedCount: result.rowCount
        });
    } catch (error) {
        console.error('Error marking all notifications as read:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการอัพเดทสถานะ'
        });
    }
});

// Get unread notifications count
router.get('/unread-count', auth, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const query = `
            SELECT COUNT(*) as unread_count
            FROM notifications
            WHERE user_id = $1 AND is_read = false
        `;
        
        const result = await pool.query(query, [userId]);
        
        res.json({
            success: true,
            unreadCount: parseInt(result.rows[0].unread_count)
        });
    } catch (error) {
        console.error('Error fetching unread count:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการโหลดจำนวนการแจ้งเตือน'
        });
    }
});

// Create notification (internal function)
async function createNotification(userId, type, message, articleId = null, metadata = null) {
    try {
        const query = `
            INSERT INTO notifications (user_id, type, message, article_id, metadata)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `;
        
        const result = await pool.query(query, [userId, type, message, articleId, metadata]);
        return result.rows[0];
    } catch (error) {
        console.error('Error creating notification:', error);
        throw error;
    }
}

// Create notification endpoint (for system/admin use)
router.post('/', auth, async (req, res) => {
    try {
        const { targetUserId, type, message, articleId, metadata } = req.body;
        
        // Only allow admins to create notifications for other users
        if (targetUserId && targetUserId !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'ไม่มีสิทธิ์สร้างการแจ้งเตือนให้ผู้ใช้อื่น'
            });
        }
        
        const userId = targetUserId || req.user.id;
        const notification = await createNotification(userId, type, message, articleId, metadata);
        
        res.status(201).json({
            success: true,
            notification: notification
        });
    } catch (error) {
        console.error('Error creating notification:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการสร้างการแจ้งเตือน'
        });
    }
});

// Helper function to create different types of notifications
async function createArticleNotification(articleId, authorId, type = 'article') {
    try {
        // Get article details
        const articleQuery = 'SELECT title FROM articles WHERE id = $1';
        const articleResult = await pool.query(articleQuery, [articleId]);
        
        if (articleResult.rowCount === 0) return;
        
        const articleTitle = articleResult.rows[0].title;
        let message = '';
        
        switch (type) {
            case 'article':
                message = `บทความใหม่: "${articleTitle}"`;
                break;
            case 'like':
                message = `มีผู้ใช้กดไลค์บทความ "${articleTitle}"`;
                break;
            case 'comment':
                message = `มีคอมเมนต์ใหม่ในบทความ "${articleTitle}"`;
                break;
        }
        
        // Create notification for all users except author (for new articles)
        if (type === 'article') {
            const usersQuery = 'SELECT id FROM users WHERE id != $1';
            const usersResult = await pool.query(usersQuery, [authorId]);
            
            for (const user of usersResult.rows) {
                await createNotification(user.id, type, message, articleId);
            }
        } else {
            // For likes/comments, notify the article author
            await createNotification(authorId, type, message, articleId);
        }
    } catch (error) {
        console.error('Error creating article notification:', error);
    }
}

// Export both router and helper functions
module.exports = {
    router,
    createNotification,
    createArticleNotification
};