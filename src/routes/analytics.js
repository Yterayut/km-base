// routes/analytics.js - Analytics and reporting routes
const express = require('express');
const { query, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireAdmin, requireEditor } = require('../middleware/auth');

const router = express.Router();

// GET /api/analytics/dashboard - Get dashboard statistics
router.get('/dashboard', authenticateToken, requireEditor, async (req, res) => {
    try {
        const timeRange = req.query.timeRange || '30'; // days
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(timeRange));

        // Get basic statistics
        const stats = await pool.query(`
            SELECT 
                (SELECT COUNT(*) FROM knowledge_articles WHERE status = 'published') as published_articles,
                (SELECT COUNT(*) FROM knowledge_articles WHERE status = 'draft') as draft_articles,
                (SELECT COUNT(*) FROM knowledge_articles WHERE created_at >= $1) as recent_articles,
                (SELECT COUNT(*) FROM users WHERE is_active = true) as active_users,
                (SELECT COUNT(*) FROM products WHERE is_active = true) as active_products,
                (SELECT COUNT(*) FROM search_analytics WHERE search_timestamp >= $1) as recent_searches,
                (SELECT SUM(views_count) FROM knowledge_articles) as total_views,
                (SELECT SUM(helpful_count) FROM knowledge_articles) as total_helpful
        `, [startDate]);

        // Get top articles by views
        const topArticles = await pool.query(`
            SELECT 
                ka.id,
                ka.title,
                ka.views_count,
                ka.helpful_count,
                p.name as product_name,
                p.color_code as product_color
            FROM knowledge_articles ka
            LEFT JOIN products p ON ka.product_id = p.id
            WHERE ka.status = 'published'
            ORDER BY ka.views_count DESC
            LIMIT 10
        `);

        // Get recent search trends
        const searchTrends = await pool.query(`
            SELECT 
                search_query,
                COUNT(*) as frequency,
                DATE(search_timestamp) as search_date
            FROM search_analytics 
            WHERE search_timestamp >= $1
            GROUP BY search_query, DATE(search_timestamp)
            ORDER BY frequency DESC, search_date DESC
            LIMIT 20
        `, [startDate]);

        // Get article creation trends
        const articleTrends = await pool.query(`
            SELECT 
                DATE(created_at) as date,
                COUNT(*) as count,
                status
            FROM knowledge_articles
            WHERE created_at >= $1
            GROUP BY DATE(created_at), status
            ORDER BY date DESC
        `, [startDate]);

        // Get product distribution
        const productStats = await pool.query(`
            SELECT 
                p.name,
                p.color_code,
                COUNT(ka.id) as article_count,
                SUM(ka.views_count) as total_views,
                SUM(ka.helpful_count) as total_helpful
            FROM products p
            LEFT JOIN knowledge_articles ka ON p.id = ka.product_id AND ka.status = 'published'
            WHERE p.is_active = true
            GROUP BY p.id, p.name, p.color_code
            ORDER BY article_count DESC
        `);

        const dashboardData = stats.rows[0];

        res.json({
            overview: {
                publishedArticles: parseInt(dashboardData.published_articles),
                draftArticles: parseInt(dashboardData.draft_articles),
                recentArticles: parseInt(dashboardData.recent_articles),
                activeUsers: parseInt(dashboardData.active_users),
                activeProducts: parseInt(dashboardData.active_products),
                recentSearches: parseInt(dashboardData.recent_searches),
                totalViews: parseInt(dashboardData.total_views) || 0,
                totalHelpful: parseInt(dashboardData.total_helpful) || 0
            },
            topArticles: topArticles.rows.map(article => ({
                id: article.id,
                title: article.title,
                viewsCount: article.views_count,
                helpfulCount: article.helpful_count,
                productName: article.product_name,
                productColor: article.product_color
            })),
            searchTrends: searchTrends.rows.map(trend => ({
                query: trend.search_query,
                frequency: parseInt(trend.frequency),
                date: trend.search_date
            })),
            articleTrends: articleTrends.rows.map(trend => ({
                date: trend.date,
                count: parseInt(trend.count),
                status: trend.status
            })),
            productStats: productStats.rows.map(product => ({
                name: product.name,
                colorCode: product.color_code,
                articleCount: parseInt(product.article_count) || 0,
                totalViews: parseInt(product.total_views) || 0,
                totalHelpful: parseInt(product.total_helpful) || 0
            })),
            timeRange: parseInt(timeRange)
        });

    } catch (error) {
        console.error('Dashboard analytics error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/search - Get search analytics
router.get('/search', authenticateToken, requireEditor, [
    query('days').optional().isInt({ min: 1, max: 365 }).withMessage('Days must be between 1 and 365'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const days = parseInt(req.query.days) || 30;
        const limit = parseInt(req.query.limit) || 50;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        // Get search statistics
        const searchStats = await pool.query(`
            SELECT 
                search_query,
                COUNT(*) as frequency,
                AVG(results_count) as avg_results,
                COUNT(CASE WHEN clicked_article IS NOT NULL THEN 1 END) as clicks,
                COUNT(CASE WHEN results_count = 0 THEN 1 END) as no_results
            FROM search_analytics
            WHERE search_timestamp >= $1
            GROUP BY search_query
            ORDER BY frequency DESC
            LIMIT $2
        `, [startDate, limit]);

        // Get daily search trends
        const dailyTrends = await pool.query(`
            SELECT 
                DATE(search_timestamp) as date,
                COUNT(*) as search_count,
                COUNT(DISTINCT search_query) as unique_queries,
                COUNT(CASE WHEN clicked_article IS NOT NULL THEN 1 END) as clicks
            FROM search_analytics
            WHERE search_timestamp >= $1
            GROUP BY DATE(search_timestamp)
            ORDER BY date DESC
        `, [startDate]);

        // Get top clicked articles from search
        const topClicked = await pool.query(`
            SELECT 
                ka.id,
                ka.title,
                COUNT(*) as click_count,
                p.name as product_name
            FROM search_analytics sa
            JOIN knowledge_articles ka ON sa.clicked_article = ka.id
            LEFT JOIN products p ON ka.product_id = p.id
            WHERE sa.search_timestamp >= $1
            GROUP BY ka.id, ka.title, p.name
            ORDER BY click_count DESC
            LIMIT 20
        `, [startDate]);

        // Get zero result queries
        const zeroResults = await pool.query(`
            SELECT 
                search_query,
                COUNT(*) as frequency
            FROM search_analytics
            WHERE search_timestamp >= $1 AND results_count = 0
            GROUP BY search_query
            ORDER BY frequency DESC
            LIMIT 20
        `, [startDate]);

        res.json({
            searchQueries: searchStats.rows.map(stat => ({
                query: stat.search_query,
                frequency: parseInt(stat.frequency),
                avgResults: parseFloat(stat.avg_results),
                clicks: parseInt(stat.clicks),
                noResults: parseInt(stat.no_results),
                clickThroughRate: stat.frequency > 0 ? (stat.clicks / stat.frequency * 100).toFixed(2) : 0
            })),
            dailyTrends: dailyTrends.rows.map(trend => ({
                date: trend.date,
                searchCount: parseInt(trend.search_count),
                uniqueQueries: parseInt(trend.unique_queries),
                clicks: parseInt(trend.clicks),
                clickThroughRate: trend.search_count > 0 ? (trend.clicks / trend.search_count * 100).toFixed(2) : 0
            })),
            topClicked: topClicked.rows.map(article => ({
                id: article.id,
                title: article.title,
                clickCount: parseInt(article.click_count),
                productName: article.product_name
            })),
            zeroResults: zeroResults.rows.map(query => ({
                query: query.search_query,
                frequency: parseInt(query.frequency)
            })),
            period: {
                days: days,
                startDate: startDate.toISOString(),
                endDate: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('Search analytics error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/articles - Get article performance analytics
router.get('/articles', authenticateToken, requireEditor, [
    query('days').optional().isInt({ min: 1, max: 365 }).withMessage('Days must be between 1 and 365'),
    query('productId').optional().isInt().withMessage('Product ID must be an integer'),
    query('sortBy').optional().isIn(['views', 'helpful', 'created', 'updated']).withMessage('Invalid sort field')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const days = parseInt(req.query.days) || 30;
        const productId = req.query.productId ? parseInt(req.query.productId) : null;
        const sortBy = req.query.sortBy || 'views';
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        // Build WHERE clause for product filter
        const productFilter = productId ? 'AND ka.product_id = $2' : '';
        const params = [startDate];
        if (productId) params.push(productId);

        // Determine sort order
        let orderBy;
        switch (sortBy) {
            case 'views':
                orderBy = 'ka.views_count DESC';
                break;
            case 'helpful':
                orderBy = 'ka.helpful_count DESC';
                break;
            case 'created':
                orderBy = 'ka.created_at DESC';
                break;
            case 'updated':
                orderBy = 'ka.updated_at DESC';
                break;
            default:
                orderBy = 'ka.views_count DESC';
        }

        // Get article performance
        const articlePerformance = await pool.query(`
            SELECT 
                ka.id,
                ka.title,
                ka.views_count,
                ka.helpful_count,
                ka.status,
                ka.created_at,
                ka.updated_at,
                ka.incident_type,
                ka.severity_level,
                p.name as product_name,
                p.color_code as product_color,
                u.full_name as author_name,
                (SELECT COUNT(*) FROM article_feedback af WHERE af.article_id = ka.id) as total_feedback,
                (SELECT COUNT(*) FROM article_feedback af WHERE af.article_id = ka.id AND af.feedback_type = 'helpful') as positive_feedback
            FROM knowledge_articles ka
            LEFT JOIN products p ON ka.product_id = p.id
            LEFT JOIN users u ON ka.author_id = u.id
            WHERE ka.status = 'published' 
              AND ka.created_at >= $1
              ${productFilter}
            ORDER BY ${orderBy}
            LIMIT 50
        `, params);

        // Get performance by severity level
        const severityStats = await pool.query(`
            SELECT 
                severity_level,
                COUNT(*) as count,
                AVG(views_count) as avg_views,
                AVG(helpful_count) as avg_helpful
            FROM knowledge_articles
            WHERE status = 'published' 
              AND created_at >= $1
              ${productFilter}
            GROUP BY severity_level
            ORDER BY 
                CASE severity_level 
                    WHEN 'critical' THEN 1
                    WHEN 'high' THEN 2
                    WHEN 'medium' THEN 3
                    WHEN 'low' THEN 4
                END
        `, params);

        // Get performance by incident type
        const incidentStats = await pool.query(`
            SELECT 
                incident_type,
                COUNT(*) as count,
                AVG(views_count) as avg_views,
                AVG(helpful_count) as avg_helpful
            FROM knowledge_articles
            WHERE status = 'published' 
              AND created_at >= $1
              AND incident_type IS NOT NULL
              ${productFilter}
            GROUP BY incident_type
            ORDER BY count DESC
            LIMIT 15
        `, params);

        res.json({
            articles: articlePerformance.rows.map(article => ({
                id: article.id,
                title: article.title,
                viewsCount: article.views_count,
                helpfulCount: article.helpful_count,
                status: article.status,
                incidentType: article.incident_type,
                severityLevel: article.severity_level,
                productName: article.product_name,
                productColor: article.product_color,
                authorName: article.author_name,
                totalFeedback: parseInt(article.total_feedback),
                positiveFeedback: parseInt(article.positive_feedback),
                feedbackRatio: article.total_feedback > 0 ? 
                    (article.positive_feedback / article.total_feedback * 100).toFixed(2) : 0,
                createdAt: article.created_at,
                updatedAt: article.updated_at
            })),
            severityStats: severityStats.rows.map(stat => ({
                severityLevel: stat.severity_level,
                count: parseInt(stat.count),
                avgViews: parseFloat(stat.avg_views).toFixed(2),
                avgHelpful: parseFloat(stat.avg_helpful).toFixed(2)
            })),
            incidentStats: incidentStats.rows.map(stat => ({
                incidentType: stat.incident_type,
                count: parseInt(stat.count),
                avgViews: parseFloat(stat.avg_views).toFixed(2),
                avgHelpful: parseFloat(stat.avg_helpful).toFixed(2)
            })),
            filters: {
                days: days,
                productId: productId,
                sortBy: sortBy
            }
        });

    } catch (error) {
        console.error('Article analytics error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/users - Get user activity analytics (admin only)
router.get('/users', authenticateToken, requireAdmin, [
    query('days').optional().isInt({ min: 1, max: 365 }).withMessage('Days must be between 1 and 365')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const days = parseInt(req.query.days) || 30;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        // Get user statistics
        const userStats = await pool.query(`
            SELECT 
                u.id,
                u.username,
                u.full_name,
                u.role,
                u.last_login,
                u.created_at,
                COUNT(ka.id) as articles_created,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_articles,
                COUNT(sa.id) as searches_made,
                COUNT(af.id) as feedback_given
            FROM users u
            LEFT JOIN knowledge_articles ka ON u.id = ka.author_id AND ka.created_at >= $1
            LEFT JOIN search_analytics sa ON u.id = sa.user_id AND sa.search_timestamp >= $1
            LEFT JOIN article_feedback af ON u.id = af.user_id AND af.created_at >= $1
            WHERE u.is_active = true
            GROUP BY u.id, u.username, u.full_name, u.role, u.last_login, u.created_at
            ORDER BY articles_created DESC, searches_made DESC
        `, [startDate]);

        // Get login activity
        const loginActivity = await pool.query(`
            SELECT 
                DATE(last_login) as date,
                COUNT(*) as login_count
            FROM users
            WHERE last_login >= $1
            GROUP BY DATE(last_login)
            ORDER BY date DESC
        `, [startDate]);

        res.json({
            users: userStats.rows.map(user => ({
                id: user.id,
                username: user.username,
                fullName: user.full_name,
                role: user.role,
                lastLogin: user.last_login,
                createdAt: user.created_at,
                activity: {
                    articlesCreated: parseInt(user.articles_created),
                    publishedArticles: parseInt(user.published_articles),
                    searchesMade: parseInt(user.searches_made),
                    feedbackGiven: parseInt(user.feedback_given)
                }
            })),
            loginActivity: loginActivity.rows.map(activity => ({
                date: activity.date,
                loginCount: parseInt(activity.login_count)
            })),
            period: {
                days: days,
                startDate: startDate.toISOString(),
                endDate: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('User analytics error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
