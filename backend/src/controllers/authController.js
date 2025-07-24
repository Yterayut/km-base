const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');

const authController = {
    async register(req, res) {
        try {
            const { firstName, lastName, email, password } = req.body;
            
            // สร้าง username จาก email (ส่วนก่อน @)
            const username = email.split('@')[0];
            const fullName = `${firstName} ${lastName}`;
            
            // ตรวจสอบว่า email หรือ username มีอยู่แล้วหรือไม่
            const existingUser = await db.query(
                'SELECT id FROM users WHERE email = $1 OR username = $2', 
                [email, username]
            );
            
            if (existingUser.rows.length > 0) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'อีเมลนี้มีอยู่ในระบบแล้ว' 
                });
            }
            
            // เข้ารหัสรหัสผ่าน
            const passwordHash = await bcrypt.hash(password, 12);
            
            // สร้างผู้ใช้ใหม่ (ใช้ schema ปัจจุบัน)
            const query = `
                INSERT INTO users (username, email, full_name, password_hash, role)
                VALUES ($1, $2, $3, $4, $5)
                RETURNING id, username, email, full_name, role, created_at
            `;
            
            // เพิ่ม timestamp สำหรับ username ที่ซ้ำ
            let finalUsername = username;
            let usernameExists = true;
            let attempts = 0;
            
            while (usernameExists && attempts < 10) {
                const checkUsername = await db.query(
                    'SELECT id FROM users WHERE username = $1', 
                    [finalUsername]
                );
                
                if (checkUsername.rows.length === 0) {
                    usernameExists = false;
                } else {
                    finalUsername = `${username}_${Date.now()}`;
                    attempts++;
                }
            }
            
            const result = await db.query(query, [finalUsername, email, fullName, passwordHash, 'user']);
            const user = result.rows[0];
            
            // สร้าง JWT token
            const token = jwt.sign(
                { 
                    id: user.id, 
                    email: user.email,
                    firstName: firstName,
                    lastName: lastName,
                    role: user.role
                },
                process.env.JWT_SECRET || 'fallback-secret',
                { expiresIn: '24h' }
            );
            
            res.json({
                success: true,
                message: 'สมัครสมาชิกสำเร็จ',
                user: {
                    id: user.id,
                    firstName: firstName,
                    lastName: lastName,
                    email: user.email,
                    role: user.role
                },
                token
            });
        } catch (error) {
            console.error('Error registering user:', error);
            
            // Handle specific database constraint violations
            if (error.code === '23505') {
                if (error.constraint === 'users_email_key') {
                    return res.status(400).json({ 
                        success: false, 
                        message: 'อีเมลนี้มีอยู่ในระบบแล้ว' 
                    });
                } else if (error.constraint === 'users_username_key') {
                    return res.status(400).json({ 
                        success: false, 
                        message: 'ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว กรุณาลองใหม่' 
                    });
                }
            }
            
            res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการสมัครสมาชิก' });
        }
    },

    async login(req, res) {
        try {
            const { email, password } = req.body;
            
            // ค้นหาผู้ใช้
            const result = await db.query(
                'SELECT * FROM users WHERE email = $1',
                [email]
            );
            
            if (result.rows.length === 0) {
                return res.status(401).json({ 
                    success: false, 
                    message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' 
                });
            }
            
            const user = result.rows[0];
            
            // ตรวจสอบรหัสผ่าน
            const isValidPassword = await bcrypt.compare(password, user.password_hash);
            
            if (!isValidPassword) {
                return res.status(401).json({ 
                    success: false, 
                    message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' 
                });
            }
            
            // แยก first_name และ last_name จาก full_name
            const names = user.full_name.split(' ');
            const firstName = names[0] || '';
            const lastName = names.slice(1).join(' ') || '';
            
            // สร้าง JWT token
            const token = jwt.sign(
                { 
                    id: user.id, 
                    email: user.email,
                    firstName: firstName,
                    lastName: lastName,
                    role: user.role
                },
                process.env.JWT_SECRET || 'fallback-secret',
                { expiresIn: '24h' }
            );
            
            res.json({
                success: true,
                message: 'เข้าสู่ระบบสำเร็จ',
                user: {
                    id: user.id,
                    firstName: firstName,
                    lastName: lastName,
                    email: user.email,
                    role: user.role
                },
                token
            });
        } catch (error) {
            console.error('Error logging in:', error);
            res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ' });
        }
    },
    async verifyToken(req, res) {
        try {
            const token = req.headers.authorization?.replace('Bearer ', '');
            
            if (!token) {
                return res.status(401).json({ success: false, message: 'ไม่พบ token' });
            }
            
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
            const result = await db.query(
                'SELECT id, username, email, full_name, role FROM users WHERE id = $1',
                [decoded.id]
            );
            
            if (result.rows.length === 0) {
                return res.status(401).json({ success: false, message: 'Token ไม่ถูกต้อง' });
            }
            
            const user = result.rows[0];
            // แยก first_name และ last_name จาก full_name
            const names = user.full_name.split(' ');
            const firstName = names[0] || '';
            const lastName = names.slice(1).join(' ') || '';
            
            res.json({ 
                success: true, 
                user: {
                    id: user.id,
                    firstName: firstName,
                    lastName: lastName,
                    email: user.email,
                    role: user.role
                }
            });
        } catch (error) {
            res.status(401).json({ success: false, message: 'Token ไม่ถูกต้อง' });
        }
    },

    async logout(req, res) {
        // สำหรับ JWT ไม่จำเป็นต้องทำอะไรใน server-side
        res.json({ success: true, message: 'ออกจากระบบสำเร็จ' });
    },

    // Google SSO placeholder functions
    async googleAuth(req, res) {
        res.json({ success: false, message: 'Google SSO ยังไม่ได้ implement' });
    },

    async googleCallback(req, res) {
        res.json({ success: false, message: 'Google SSO ยังไม่ได้ implement' });
    },

    async refreshToken(req, res) {
        res.json({ success: false, message: 'Refresh token ยังไม่ได้ implement' });
    }
};

module.exports = authController;
