const jwt = require('jsonwebtoken');
const db = require('../config/database');

const authMiddleware = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ 
                success: false, 
                message: 'กรุณาเข้าสู่ระบบก่อนใช้งานฟีเจอร์นี้' 
            });
        }
        
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
        
        // ตรวจสอบว่าผู้ใช้ยังคงมีอยู่ในระบบ
        const result = await db.query(
            'SELECT id, username, email, full_name FROM users WHERE id = $1 AND is_active = true',
            [decoded.id]
        );
        
        if (result.rows.length === 0) {
            return res.status(401).json({ 
                success: false, 
                message: 'ไม่พบผู้ใช้ในระบบ' 
            });
        }
        
        req.user = result.rows[0];
        next();
    } catch (error) {
        console.error('Auth middleware error:', error);
        return res.status(401).json({ 
            success: false, 
            message: 'Token ไม่ถูกต้องหรือหมดอายุ' 
        });
    }
};

// Alias for backward compatibility
const authenticateToken = authMiddleware;

// Admin authorization middleware
const requireAdmin = async (req, res, next) => {
    try {
        if (!req.user) {
            return res.status(401).json({ 
                success: false, 
                message: 'กรุณาเข้าสู่ระบบก่อน' 
            });
        }

        // Check if user is admin (you may need to adjust this based on your user table structure)
        const result = await db.query(
            'SELECT role FROM users WHERE id = $1',
            [req.user.id]
        );

        if (result.rows.length === 0 || result.rows[0].role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'คุณไม่มีสิทธิ์ในการดำเนินการนี้' 
            });
        }

        next();
    } catch (error) {
        console.error('Admin middleware error:', error);
        return res.status(500).json({ 
            success: false, 
            message: 'เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์' 
        });
    }
};

// Editor authorization middleware
const requireEditor = async (req, res, next) => {
    try {
        if (!req.user) {
            return res.status(401).json({ 
                success: false, 
                message: 'กรุณาเข้าสู่ระบบก่อน' 
            });
        }

        // Check if user is editor or admin
        const result = await db.query(
            'SELECT role FROM users WHERE id = $1',
            [req.user.id]
        );

        if (result.rows.length === 0 || !['editor', 'admin'].includes(result.rows[0].role)) {
            return res.status(403).json({ 
                success: false, 
                message: 'คุณไม่มีสิทธิ์ในการแก้ไขเนื้อหา' 
            });
        }

        next();
    } catch (error) {
        console.error('Editor middleware error:', error);
        return res.status(500).json({ 
            success: false, 
            message: 'เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์' 
        });
    }
};

module.exports = { 
    authMiddleware, 
    authenticateToken, 
    requireAdmin,
    requireEditor 
};
