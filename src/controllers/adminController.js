// controllers/adminController.js - Admin Dashboard Controller
const pool = require('../config/database');

class AdminController {
    // Get main admin dashboard overview
    async getDashboardOverview(req, res) {
        try {
            const timeRange = req.query.timeRange || '30'; // days
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - parseInt(timeRange));

            // Get comprehensive system statistics
            const systemStats = await pool.query(`
                SELECT 
                    -- User Statistics
                    (SELECT COUNT(*) FROM users WHERE is_active = true) as active_users,
                    (SELECT COUNT(*) FROM users WHERE is_active = false) as inactive_users,
                    (SELECT COUNT(*) FROM users WHERE created_at >= $1) as new_users,
                    (SELECT COUNT(*) FROM users WHERE last_login >= $1) as active_logins,
                    
                    -- Content Statistics
                    (SELECT COUNT(*) FROM knowledge_articles WHERE status = 'published') as published_articles,
                    (SELECT COUNT(*) FROM knowledge_articles WHERE status = 'draft') as draft_articles,
                    (SELECT COUNT(*) FROM knowledge_articles WHERE status = 'archived') as archived_articles,
                    (SELECT COUNT(*) FROM knowledge_articles WHERE created_at >= $1) as recent_articles,
                    
                    -- Engagement Statistics
                    (SELECT SUM(views_count) FROM knowledge_articles) as total_views,
                    (SELECT SUM(helpful_count) FROM knowledge_articles) as total_helpful,
                    (SELECT COUNT(*) FROM article_feedback WHERE created_at >= $1) as recent_feedback,
                    (SELECT COUNT(*) FROM search_analytics WHERE search_timestamp >= $1) as recent_searches,
                    
                    -- Product Statistics
                    (SELECT COUNT(*) FROM products WHERE is_active = true) as active_products,
                    
                    -- System Health
                    (SELECT COUNT(*) FROM admin_audit_logs WHERE created_at >= $1) as admin_actions
            `, [startDate]);

            // Get user role distribution
            const roleDistribution = await pool.query(`
                SELECT 
                    role,
                    COUNT(*) as count,
                    COUNT(CASE WHEN is_active = true THEN 1 END) as active_count
                FROM users
                GROUP BY role
                ORDER BY count DESC
            `);

            // Get daily login trends
            const loginTrends = await pool.query(`
                SELECT 
                    DATE(last_login) as date,
                    COUNT(*) as login_count,
                    COUNT(DISTINCT id) as unique_users
                FROM users
                WHERE last_login >= $1
                GROUP BY DATE(last_login)
                ORDER BY date DESC
                LIMIT 30
            `, [startDate]);

            // Get top performing articles
            const topArticles = await pool.query(`
                SELECT 
                    ka.id,
                    ka.title,
                    ka.views_count,
                    ka.helpful_count,
                    ka.status,
                    p.name as product_name,
                    p.color_code as product_color,
                    u.full_name as author_name
                FROM knowledge_articles ka
                LEFT JOIN products p ON ka.product_id = p.id
                LEFT JOIN users u ON ka.author_id = u.id
                WHERE ka.status = 'published'
                ORDER BY ka.views_count DESC
                LIMIT 10
            `);

            // Get recent user activity
            const recentActivity = await pool.query(`
                SELECT 
                    u.id,
                    u.full_name,
                    u.username,
                    u.last_login,
                    COUNT(ka.id) as articles_created,
                    COUNT(af.id) as feedback_given
                FROM users u
                LEFT JOIN knowledge_articles ka ON u.id = ka.author_id AND ka.created_at >= $1
                LEFT JOIN article_feedback af ON u.id = af.user_id AND af.created_at >= $1
                WHERE u.is_active = true
                GROUP BY u.id, u.full_name, u.username, u.last_login
                ORDER BY u.last_login DESC
                LIMIT 10
            `, [startDate]);

            const stats = systemStats.rows[0];

            res.json({
                success: true,
                data: {
                    overview: {
                        users: {
                            active: parseInt(stats.active_users),
                            inactive: parseInt(stats.inactive_users),
                            new: parseInt(stats.new_users),
                            recentLogins: parseInt(stats.active_logins),
                            total: parseInt(stats.active_users) + parseInt(stats.inactive_users)
                        },
                        content: {
                            published: parseInt(stats.published_articles),
                            draft: parseInt(stats.draft_articles),
                            archived: parseInt(stats.archived_articles),
                            recent: parseInt(stats.recent_articles),
                            total: parseInt(stats.published_articles) + parseInt(stats.draft_articles) + parseInt(stats.archived_articles)
                        },
                        engagement: {
                            totalViews: parseInt(stats.total_views) || 0,
                            totalHelpful: parseInt(stats.total_helpful) || 0,
                            recentFeedback: parseInt(stats.recent_feedback),
                            recentSearches: parseInt(stats.recent_searches)
                        },
                        system: {
                            activeProducts: parseInt(stats.active_products),
                            adminActions: parseInt(stats.admin_actions)
                        }
                    },
                    roleDistribution: roleDistribution.rows.map(role => ({
                        role: role.role,
                        count: parseInt(role.count),
                        activeCount: parseInt(role.active_count)
                    })),
                    loginTrends: loginTrends.rows.map(trend => ({
                        date: trend.date,
                        loginCount: parseInt(trend.login_count),
                        uniqueUsers: parseInt(trend.unique_users)
                    })),
                    topArticles: topArticles.rows.map(article => ({
                        id: article.id,
                        title: article.title,
                        viewsCount: article.views_count,
                        helpfulCount: article.helpful_count,
                        productName: article.product_name,
                        productColor: article.product_color,
                        authorName: article.author_name
                    })),
                    recentActivity: recentActivity.rows.map(user => ({
                        id: user.id,
                        fullName: user.full_name,
                        username: user.username,
                        lastLogin: user.last_login,
                        articlesCreated: parseInt(user.articles_created),
                        feedbackGiven: parseInt(user.feedback_given)
                    }))
                },
                meta: {
                    timestamp: new Date().toISOString(),
                    timeRange: parseInt(timeRange),
                    startDate: startDate.toISOString()
                }
            });

        } catch (error) {
            console.error('Admin dashboard overview error:', error);
            res.status(500).json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูล dashboard',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    // Get user management data
    async getUserManagement(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 50;
            const offset = (page - 1) * limit;
            const search = req.query.search || '';
            const role = req.query.role || '';
            const status = req.query.status || '';

            let whereClause = 'WHERE 1=1';
            const params = [];

            if (search) {
                whereClause += ` AND (u.username ILIKE $${params.length + 1} OR u.full_name ILIKE $${params.length + 1} OR u.email ILIKE $${params.length + 1})`;
                params.push(`%${search}%`);
            }

            if (role) {
                whereClause += ` AND u.role = $${params.length + 1}`;
                params.push(role);
            }

            if (status === 'active') {
                whereClause += ` AND u.is_active = true`;
            } else if (status === 'inactive') {
                whereClause += ` AND u.is_active = false`;
            }

            // Get users with activity data
            const usersQuery = `
                SELECT 
                    u.id,
                    u.username,
                    u.email,
                    u.full_name,
                    u.role,
                    u.is_active,
                    u.last_login,
                    u.created_at,
                    COUNT(ka.id) as articles_count,
                    COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_articles,
                    COUNT(af.id) as feedback_count,
                    COUNT(sa.id) as search_count
                FROM users u
                LEFT JOIN knowledge_articles ka ON u.id = ka.author_id
                LEFT JOIN article_feedback af ON u.id = af.user_id
                LEFT JOIN search_analytics sa ON u.id = sa.user_id
                ${whereClause}
                GROUP BY u.id, u.username, u.email, u.full_name, u.role, u.is_active, u.last_login, u.created_at
                ORDER BY u.created_at DESC
                LIMIT $${params.length + 1} OFFSET $${params.length + 2}
            `;

            params.push(limit, offset);

            const users = await pool.query(usersQuery, params);

            // Get total count for pagination
            const countQuery = `
                SELECT COUNT(*) as total
                FROM users u
                ${whereClause}
            `;
            const countParams = params.slice(0, -2); // Remove limit and offset
            const totalCount = await pool.query(countQuery, countParams);

            res.json({
                success: true,
                data: {
                    users: users.rows.map(user => ({
                        id: user.id,
                        username: user.username,
                        email: user.email,
                        fullName: user.full_name,
                        role: user.role,
                        isActive: user.is_active,
                        lastLogin: user.last_login,
                        createdAt: user.created_at,
                        activity: {
                            articlesCount: parseInt(user.articles_count),
                            publishedArticles: parseInt(user.published_articles),
                            feedbackCount: parseInt(user.feedback_count),
                            searchCount: parseInt(user.search_count)
                        }
                    }))
                },
                meta: {
                    pagination: {
                        page: page,
                        limit: limit,
                        total: parseInt(totalCount.rows[0].total),
                        pages: Math.ceil(parseInt(totalCount.rows[0].total) / limit)
                    },
                    timestamp: new Date().toISOString()
                }
            });

        } catch (error) {
            console.error('User management error:', error);
            res.status(500).json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูลผู้ใช้',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    // Get system health metrics
    async getSystemHealth(req, res) {
        try {
            // Database connection test
            const dbTest = await pool.query('SELECT NOW() as current_time');
            
            // Get system metrics
            const systemMetrics = await pool.query(`
                SELECT 
                    (SELECT COUNT(*) FROM pg_stat_activity WHERE state = 'active') as active_connections,
                    (SELECT COUNT(*) FROM pg_stat_activity) as total_connections,
                    (SELECT setting FROM pg_settings WHERE name = 'max_connections') as max_connections
            `);

            // Get recent error logs (if we have error logging table)
            const recentErrors = await pool.query(`
                SELECT 
                    created_at,
                    details->>'error' as error_message,
                    details->>'endpoint' as endpoint
                FROM admin_audit_logs
                WHERE action = 'error'
                  AND created_at >= NOW() - INTERVAL '24 hours'
                ORDER BY created_at DESC
                LIMIT 10
            `);

            // Get disk usage and other system stats
            const systemStats = systemMetrics.rows[0];

            res.json({
                success: true,
                data: {
                    database: {
                        status: 'healthy',
                        activeConnections: parseInt(systemStats.active_connections),
                        totalConnections: parseInt(systemStats.total_connections),
                        maxConnections: parseInt(systemStats.max_connections),
                        connectionUsage: ((systemStats.total_connections / systemStats.max_connections) * 100).toFixed(2)
                    },
                    server: {
                        uptime: process.uptime(),
                        memoryUsage: process.memoryUsage(),
                        nodeVersion: process.version,
                        environment: process.env.NODE_ENV || 'development'
                    },
                    recentErrors: recentErrors.rows.map(error => ({
                        timestamp: error.created_at,
                        message: error.error_message,
                        endpoint: error.endpoint
                    }))
                },
                meta: {
                    timestamp: new Date().toISOString(),
                    healthCheck: 'passed'
                }
            });

        } catch (error) {
            console.error('System health check error:', error);
            res.status(500).json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการตรวจสอบสุขภาพระบบ',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    // Get admin audit logs
    async getAuditLogs(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 50;
            const offset = (page - 1) * limit;
            const action = req.query.action || '';
            const adminId = req.query.adminId || '';
            const startDate = req.query.startDate;
            const endDate = req.query.endDate;

            let whereClause = 'WHERE 1=1';
            const params = [];

            if (action) {
                whereClause += ` AND action = $${params.length + 1}`;
                params.push(action);
            }

            if (adminId) {
                whereClause += ` AND admin_id = $${params.length + 1}`;
                params.push(adminId);
            }

            if (startDate) {
                whereClause += ` AND created_at >= $${params.length + 1}`;
                params.push(startDate);
            }

            if (endDate) {
                whereClause += ` AND created_at <= $${params.length + 1}`;
                params.push(endDate);
            }

            const logsQuery = `
                SELECT 
                    al.id,
                    al.action,
                    al.target_type,
                    al.target_id,
                    al.details,
                    al.ip_address,
                    al.created_at,
                    u.full_name as admin_name,
                    u.username as admin_username
                FROM admin_audit_logs al
                LEFT JOIN users u ON al.admin_id = u.id
                ${whereClause}
                ORDER BY al.created_at DESC
                LIMIT $${params.length + 1} OFFSET $${params.length + 2}
            `;

            params.push(limit, offset);

            const logs = await pool.query(logsQuery, params);

            // Get total count
            const countQuery = `
                SELECT COUNT(*) as total
                FROM admin_audit_logs
                ${whereClause}
            `;
            const countParams = params.slice(0, -2);
            const totalCount = await pool.query(countQuery, countParams);

            res.json({
                success: true,
                data: {
                    logs: logs.rows.map(log => ({
                        id: log.id,
                        action: log.action,
                        targetType: log.target_type,
                        targetId: log.target_id,
                        details: log.details,
                        ipAddress: log.ip_address,
                        createdAt: log.created_at,
                        admin: {
                            name: log.admin_name,
                            username: log.admin_username
                        }
                    }))
                },
                meta: {
                    pagination: {
                        page: page,
                        limit: limit,
                        total: parseInt(totalCount.rows[0].total),
                        pages: Math.ceil(parseInt(totalCount.rows[0].total) / limit)
                    },
                    timestamp: new Date().toISOString()
                }
            });

        } catch (error) {
            console.error('Audit logs error:', error);
            res.status(500).json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูล audit logs',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    // Update user status (activate/deactivate)
    async updateUserStatus(req, res) {
        try {
            const userId = parseInt(req.params.id);
            const { isActive } = req.body;

            if (typeof isActive !== 'boolean') {
                return res.status(400).json({
                    success: false,
                    message: 'isActive must be a boolean value'
                });
            }

            // Update user status
            const result = await pool.query(
                'UPDATE users SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
                [isActive, userId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบผู้ใช้ที่ต้องการอัปเดต'
                });
            }

            // Log admin action
            await pool.query(
                'INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, details, ip_address) VALUES ($1, $2, $3, $4, $5, $6)',
                [
                    req.user.id,
                    'user_status_update',
                    'user',
                    userId,
                    { isActive: isActive },
                    req.ip
                ]
            );

            res.json({
                success: true,
                message: `ผู้ใช้ถูก${isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}เรียบร้อยแล้ว`,
                data: {
                    user: {
                        id: result.rows[0].id,
                        username: result.rows[0].username,
                        fullName: result.rows[0].full_name,
                        isActive: result.rows[0].is_active
                    }
                }
            });

        } catch (error) {
            console.error('Update user status error:', error);
            res.status(500).json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการอัปเดตสถานะผู้ใช้',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    // Update user role
    async updateUserRole(req, res) {
        try {
            const userId = parseInt(req.params.id);
            const { role } = req.body;

            if (!['admin', 'editor', 'user'].includes(role)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid role. Must be admin, editor, or user'
                });
            }

            // Prevent admin from removing their own admin role
            if (req.user.id === userId && role !== 'admin') {
                return res.status(400).json({
                    success: false,
                    message: 'คุณไม่สามารถเปลี่ยนบทบาทของตัวเองได้'
                });
            }

            // Update user role
            const result = await pool.query(
                'UPDATE users SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
                [role, userId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบผู้ใช้ที่ต้องการอัปเดต'
                });
            }

            // Log admin action
            await pool.query(
                'INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, details, ip_address) VALUES ($1, $2, $3, $4, $5, $6)',
                [
                    req.user.id,
                    'user_role_update',
                    'user',
                    userId,
                    { newRole: role, oldRole: result.rows[0].role },
                    req.ip
                ]
            );

            res.json({
                success: true,
                message: 'บทบาทของผู้ใช้ถูกอัปเดตเรียบร้อยแล้ว',
                data: {
                    user: {
                        id: result.rows[0].id,
                        username: result.rows[0].username,
                        fullName: result.rows[0].full_name,
                        role: result.rows[0].role
                    }
                }
            });

        } catch (error) {
            console.error('Update user role error:', error);
            res.status(500).json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการอัปเดตบทบาทผู้ใช้',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }
}

module.exports = new AdminController();