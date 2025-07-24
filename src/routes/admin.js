// routes/admin.js - Admin Dashboard Routes
const express = require('express');
const rateLimit = require('express-rate-limit');
const { body, query, param, validationResult } = require('express-validator');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const adminController = require('../controllers/adminController');

const router = express.Router();

// Rate limiting for admin endpoints
const adminLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200, // 200 requests per window
    message: {
        success: false,
        message: 'Too many admin requests from this IP, please try again later.',
        retryAfter: Math.ceil(15 * 60 * 1000 / 1000) // in seconds
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// User management specific rate limiting
const userManagementLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 50, // 50 requests per window
    message: {
        success: false,
        message: 'Too many user management requests from this IP, please try again later.',
        retryAfter: Math.ceil(15 * 60 * 1000 / 1000)
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// Validation middleware
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array()
        });
    }
    next();
};

// Apply rate limiting to all admin routes
router.use(adminLimiter);

// Apply authentication to all admin routes
router.use(authenticateToken);
router.use(requireAdmin);

// GET /api/admin/dashboard - Main dashboard overview
router.get('/dashboard', [
    query('timeRange')
        .optional()
        .isInt({ min: 1, max: 365 })
        .withMessage('Time range must be between 1 and 365 days'),
    handleValidationErrors
], adminController.getDashboardOverview);

// GET /api/admin/users - User management data
router.get('/users', [
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
    query('search')
        .optional()
        .isLength({ max: 255 })
        .withMessage('Search term must be less than 255 characters'),
    query('role')
        .optional()
        .isIn(['admin', 'editor', 'user'])
        .withMessage('Role must be admin, editor, or user'),
    query('status')
        .optional()
        .isIn(['active', 'inactive'])
        .withMessage('Status must be active or inactive'),
    handleValidationErrors
], adminController.getUserManagement);

// GET /api/admin/system-health - System health metrics
router.get('/system-health', adminController.getSystemHealth);

// GET /api/admin/audit-logs - Admin audit logs
router.get('/audit-logs', [
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
    query('action')
        .optional()
        .isLength({ max: 100 })
        .withMessage('Action must be less than 100 characters'),
    query('adminId')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Admin ID must be a positive integer'),
    query('startDate')
        .optional()
        .isISO8601()
        .withMessage('Start date must be a valid ISO 8601 date'),
    query('endDate')
        .optional()
        .isISO8601()
        .withMessage('End date must be a valid ISO 8601 date'),
    handleValidationErrors
], adminController.getAuditLogs);

// POST /api/admin/users/:id/status - Update user status (activate/deactivate)
router.post('/users/:id/status', [
    userManagementLimiter,
    param('id')
        .isInt({ min: 1 })
        .withMessage('User ID must be a positive integer'),
    body('isActive')
        .isBoolean()
        .withMessage('isActive must be a boolean value'),
    handleValidationErrors
], adminController.updateUserStatus);

// POST /api/admin/users/:id/role - Update user role
router.post('/users/:id/role', [
    userManagementLimiter,
    param('id')
        .isInt({ min: 1 })
        .withMessage('User ID must be a positive integer'),
    body('role')
        .isIn(['admin', 'editor', 'user'])
        .withMessage('Role must be admin, editor, or user'),
    handleValidationErrors
], adminController.updateUserRole);

// GET /api/admin/analytics - Enhanced analytics (extending existing analytics)
router.get('/analytics', [
    query('timeRange')
        .optional()
        .isInt({ min: 1, max: 365 })
        .withMessage('Time range must be between 1 and 365 days'),
    query('type')
        .optional()
        .isIn(['dashboard', 'users', 'content', 'search', 'engagement'])
        .withMessage('Analytics type must be dashboard, users, content, search, or engagement'),
    handleValidationErrors
], async (req, res) => {
    try {
        const timeRange = req.query.timeRange || '30';
        const type = req.query.type || 'dashboard';
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(timeRange));

        let analyticsData = {};

        switch (type) {
            case 'users':
                // User analytics
                const userAnalytics = await pool.query(`
                    SELECT 
                        DATE(created_at) as date,
                        COUNT(*) as new_users,
                        COUNT(CASE WHEN role = 'admin' THEN 1 END) as new_admins,
                        COUNT(CASE WHEN role = 'editor' THEN 1 END) as new_editors,
                        COUNT(CASE WHEN role = 'user' THEN 1 END) as new_users_basic
                    FROM users
                    WHERE created_at >= $1
                    GROUP BY DATE(created_at)
                    ORDER BY date DESC
                `, [startDate]);

                analyticsData = {
                    userGrowth: userAnalytics.rows.map(row => ({
                        date: row.date,
                        newUsers: parseInt(row.new_users),
                        newAdmins: parseInt(row.new_admins),
                        newEditors: parseInt(row.new_editors),
                        newBasicUsers: parseInt(row.new_users_basic)
                    }))
                };
                break;

            case 'content':
                // Content analytics
                const contentAnalytics = await pool.query(`
                    SELECT 
                        DATE(created_at) as date,
                        COUNT(*) as total_articles,
                        COUNT(CASE WHEN status = 'published' THEN 1 END) as published,
                        COUNT(CASE WHEN status = 'draft' THEN 1 END) as drafts,
                        AVG(views_count) as avg_views,
                        AVG(helpful_count) as avg_helpful
                    FROM knowledge_articles
                    WHERE created_at >= $1
                    GROUP BY DATE(created_at)
                    ORDER BY date DESC
                `, [startDate]);

                analyticsData = {
                    contentGrowth: contentAnalytics.rows.map(row => ({
                        date: row.date,
                        totalArticles: parseInt(row.total_articles),
                        published: parseInt(row.published),
                        drafts: parseInt(row.drafts),
                        avgViews: parseFloat(row.avg_views) || 0,
                        avgHelpful: parseFloat(row.avg_helpful) || 0
                    }))
                };
                break;

            case 'engagement':
                // Engagement analytics
                const engagementAnalytics = await pool.query(`
                    SELECT 
                        DATE(created_at) as date,
                        COUNT(*) as total_feedback,
                        COUNT(CASE WHEN feedback_type = 'helpful' THEN 1 END) as helpful_feedback,
                        COUNT(CASE WHEN feedback_type = 'not_helpful' THEN 1 END) as not_helpful_feedback
                    FROM article_feedback
                    WHERE created_at >= $1
                    GROUP BY DATE(created_at)
                    ORDER BY date DESC
                `, [startDate]);

                const searchAnalytics = await pool.query(`
                    SELECT 
                        DATE(search_timestamp) as date,
                        COUNT(*) as total_searches,
                        COUNT(DISTINCT search_query) as unique_queries,
                        COUNT(CASE WHEN clicked_article IS NOT NULL THEN 1 END) as clicks
                    FROM search_analytics
                    WHERE search_timestamp >= $1
                    GROUP BY DATE(search_timestamp)
                    ORDER BY date DESC
                `, [startDate]);

                analyticsData = {
                    feedback: engagementAnalytics.rows.map(row => ({
                        date: row.date,
                        totalFeedback: parseInt(row.total_feedback),
                        helpfulFeedback: parseInt(row.helpful_feedback),
                        notHelpfulFeedback: parseInt(row.not_helpful_feedback)
                    })),
                    search: searchAnalytics.rows.map(row => ({
                        date: row.date,
                        totalSearches: parseInt(row.total_searches),
                        uniqueQueries: parseInt(row.unique_queries),
                        clicks: parseInt(row.clicks)
                    }))
                };
                break;

            default:
                // Dashboard analytics (comprehensive overview)
                const dashboardAnalytics = await pool.query(`
                    SELECT 
                        (SELECT COUNT(*) FROM users WHERE is_active = true) as active_users,
                        (SELECT COUNT(*) FROM knowledge_articles WHERE status = 'published') as published_articles,
                        (SELECT SUM(views_count) FROM knowledge_articles) as total_views,
                        (SELECT COUNT(*) FROM search_analytics WHERE search_timestamp >= $1) as recent_searches,
                        (SELECT COUNT(*) FROM article_feedback WHERE created_at >= $1) as recent_feedback
                `, [startDate]);

                analyticsData = {
                    overview: dashboardAnalytics.rows[0]
                };
        }

        res.json({
            success: true,
            data: analyticsData,
            meta: {
                type: type,
                timeRange: parseInt(timeRange),
                startDate: startDate.toISOString(),
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('Admin analytics error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการดึงข้อมูลการวิเคราะห์',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
});

// GET /api/admin/content-management - Content management statistics
router.get('/content-management', [
    query('timeRange')
        .optional()
        .isInt({ min: 1, max: 365 })
        .withMessage('Time range must be between 1 and 365 days'),
    handleValidationErrors
], async (req, res) => {
    try {
        const timeRange = req.query.timeRange || '30';
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(timeRange));

        // Get content statistics
        const contentStats = await pool.query(`
            SELECT 
                status,
                COUNT(*) as count,
                AVG(views_count) as avg_views,
                AVG(helpful_count) as avg_helpful,
                COUNT(CASE WHEN created_at >= $1 THEN 1 END) as recent_count
            FROM knowledge_articles
            GROUP BY status
            ORDER BY count DESC
        `, [startDate]);

        // Get top authors
        const topAuthors = await pool.query(`
            SELECT 
                u.id,
                u.full_name,
                u.username,
                COUNT(ka.id) as articles_count,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_count,
                AVG(ka.views_count) as avg_views,
                AVG(ka.helpful_count) as avg_helpful
            FROM users u
            LEFT JOIN knowledge_articles ka ON u.id = ka.author_id
            WHERE u.role IN ('admin', 'editor')
            GROUP BY u.id, u.full_name, u.username
            HAVING COUNT(ka.id) > 0
            ORDER BY articles_count DESC
            LIMIT 10
        `);

        // Get content by product
        const contentByProduct = await pool.query(`
            SELECT 
                p.id,
                p.name,
                p.color_code,
                COUNT(ka.id) as articles_count,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_count,
                SUM(ka.views_count) as total_views,
                SUM(ka.helpful_count) as total_helpful
            FROM products p
            LEFT JOIN knowledge_articles ka ON p.id = ka.product_id
            WHERE p.is_active = true
            GROUP BY p.id, p.name, p.color_code
            ORDER BY articles_count DESC
        `);

        res.json({
            success: true,
            data: {
                contentStats: contentStats.rows.map(stat => ({
                    status: stat.status,
                    count: parseInt(stat.count),
                    avgViews: parseFloat(stat.avg_views) || 0,
                    avgHelpful: parseFloat(stat.avg_helpful) || 0,
                    recentCount: parseInt(stat.recent_count)
                })),
                topAuthors: topAuthors.rows.map(author => ({
                    id: author.id,
                    fullName: author.full_name,
                    username: author.username,
                    articlesCount: parseInt(author.articles_count),
                    publishedCount: parseInt(author.published_count),
                    avgViews: parseFloat(author.avg_views) || 0,
                    avgHelpful: parseFloat(author.avg_helpful) || 0
                })),
                contentByProduct: contentByProduct.rows.map(product => ({
                    id: product.id,
                    name: product.name,
                    colorCode: product.color_code,
                    articlesCount: parseInt(product.articles_count) || 0,
                    publishedCount: parseInt(product.published_count) || 0,
                    totalViews: parseInt(product.total_views) || 0,
                    totalHelpful: parseInt(product.total_helpful) || 0
                }))
            },
            meta: {
                timeRange: parseInt(timeRange),
                startDate: startDate.toISOString(),
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('Content management error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการดึงข้อมูลการจัดการเนื้อหา',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
});

// GET /api/admin/security-reports - Security and access reports
router.get('/security-reports', [
    query('timeRange')
        .optional()
        .isInt({ min: 1, max: 365 })
        .withMessage('Time range must be between 1 and 365 days'),
    handleValidationErrors
], async (req, res) => {
    try {
        const timeRange = req.query.timeRange || '30';
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(timeRange));

        // Get failed login attempts (assuming we track them)
        const failedLogins = await pool.query(`
            SELECT 
                ip_address,
                COUNT(*) as attempts,
                MAX(created_at) as last_attempt
            FROM admin_audit_logs
            WHERE action = 'failed_login'
              AND created_at >= $1
            GROUP BY ip_address
            ORDER BY attempts DESC
            LIMIT 10
        `, [startDate]);

        // Get admin activity summary
        const adminActivity = await pool.query(`
            SELECT 
                u.id,
                u.full_name,
                u.username,
                COUNT(al.id) as actions_count,
                COUNT(DISTINCT al.action) as unique_actions,
                MAX(al.created_at) as last_action
            FROM users u
            LEFT JOIN admin_audit_logs al ON u.id = al.admin_id AND al.created_at >= $1
            WHERE u.role = 'admin'
            GROUP BY u.id, u.full_name, u.username
            ORDER BY actions_count DESC
        `, [startDate]);

        // Get most common admin actions
        const commonActions = await pool.query(`
            SELECT 
                action,
                COUNT(*) as count,
                COUNT(DISTINCT admin_id) as unique_admins
            FROM admin_audit_logs
            WHERE created_at >= $1
            GROUP BY action
            ORDER BY count DESC
            LIMIT 10
        `, [startDate]);

        res.json({
            success: true,
            data: {
                failedLogins: failedLogins.rows.map(login => ({
                    ipAddress: login.ip_address,
                    attempts: parseInt(login.attempts),
                    lastAttempt: login.last_attempt
                })),
                adminActivity: adminActivity.rows.map(admin => ({
                    id: admin.id,
                    fullName: admin.full_name,
                    username: admin.username,
                    actionsCount: parseInt(admin.actions_count),
                    uniqueActions: parseInt(admin.unique_actions),
                    lastAction: admin.last_action
                })),
                commonActions: commonActions.rows.map(action => ({
                    action: action.action,
                    count: parseInt(action.count),
                    uniqueAdmins: parseInt(action.unique_admins)
                }))
            },
            meta: {
                timeRange: parseInt(timeRange),
                startDate: startDate.toISOString(),
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('Security reports error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการดึงรายงานความปลอดภัย',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
});

// Error handling middleware for admin routes
router.use((error, req, res, next) => {
    console.error('Admin route error:', {
        message: error.message,
        stack: error.stack,
        url: req.url,
        method: req.method,
        user: req.user?.id,
        timestamp: new Date().toISOString()
    });
    
    res.status(500).json({
        success: false,
        message: 'เกิดข้อผิดพลาดในระบบ admin',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
});

module.exports = router;