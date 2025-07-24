// routes/search.js - Search functionality routes
const express = require('express');
const { query, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/search - Full-text search with suggestions
router.get('/', [
    query('q')
        .notEmpty()
        .withMessage('Search query is required')
        .isLength({ min: 2, max: 255 })
        .withMessage('Search query must be between 2 and 255 characters'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50'),
    query('productId').optional().isInt().withMessage('Product ID must be an integer'),
    query('severityLevel').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid severity level'),
    query('incidentType').optional().isLength({ max: 50 }).withMessage('Incident type must not exceed 50 characters'),
    query('sortBy').optional().isIn(['relevance', 'created_at', 'views_count', 'helpful_count']).withMessage('Invalid sort field')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const searchQuery = req.query.q.trim();
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;
        const sortBy = req.query.sortBy || 'relevance';

        // Build WHERE clause for filters
        const conditions = [];
        const values = [searchQuery];
        let paramCount = 2;

        // Only show published articles to regular users
        if (!req.user || req.user.role === 'user') {
            conditions.push(`ka.status = 'published'`);
        } else if (req.query.status) {
            conditions.push(`ka.status = $${paramCount}`);
            values.push(req.query.status);
            paramCount++;
        }

        if (req.query.productId) {
            conditions.push(`ka.product_id = $${paramCount}`);
            values.push(parseInt(req.query.productId));
            paramCount++;
        }

        if (req.query.severityLevel) {
            conditions.push(`ka.severity_level = $${paramCount}`);
            values.push(req.query.severityLevel);
            paramCount++;
        }

        if (req.query.incidentType) {
            conditions.push(`ka.incident_type ILIKE $${paramCount}`);
            values.push(`%${req.query.incidentType}%`);
            paramCount++;
        }

        const whereClause = conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : '';

        // Determine sort order
        let orderBy;
        switch (sortBy) {
            case 'relevance':
                orderBy = 'ts_rank(ka.search_vector, plainto_tsquery($1)) DESC, ka.helpful_count DESC';
                break;
            case 'created_at':
                orderBy = 'ka.created_at DESC';
                break;
            case 'views_count':
                orderBy = 'ka.views_count DESC';
                break;
            case 'helpful_count':
                orderBy = 'ka.helpful_count DESC';
                break;
            default:
                orderBy = 'ts_rank(ka.search_vector, plainto_tsquery($1)) DESC';
        }

        // Full-text search query
        const searchQuerySQL = `
            SELECT 
                ka.id,
                ka.title,
                ka.summary,
                ka.product_id,
                ka.author_id,
                ka.incident_type,
                ka.severity_level,
                ka.status,
                ka.views_count,
                ka.helpful_count,
                ka.tags,
                ka.created_at,
                ka.updated_at,
                p.name as product_name,
                p.color_code as product_color,
                u.full_name as author_name,
                u.username as author_username,
                ts_rank(ka.search_vector, plainto_tsquery($1)) as relevance_score,
                ts_headline('english', ka.content, plainto_tsquery($1), 
                    'MaxWords=30, MinWords=10, ShortWord=3, HighlightAll=false') as highlight
            FROM knowledge_articles ka
            LEFT JOIN products p ON ka.product_id = p.id
            LEFT JOIN users u ON ka.author_id = u.id
            WHERE ka.search_vector @@ plainto_tsquery($1)
            ${whereClause}
            ORDER BY ${orderBy}
            LIMIT $${paramCount} OFFSET $${paramCount + 1}
        `;

        values.push(limit, offset);

        // Get search results
        const searchResult = await pool.query(searchQuerySQL, values);

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as total
            FROM knowledge_articles ka
            WHERE ka.search_vector @@ plainto_tsquery($1)
            ${whereClause}
        `;
        
        const countValues = values.slice(0, -2); // Remove limit and offset
        const countResult = await pool.query(countQuery, countValues);
        const total = parseInt(countResult.rows[0].total);

        // Log search analytics if user is authenticated
        if (req.user) {
            await pool.query(
                'INSERT INTO search_analytics (search_query, results_count, user_id) VALUES ($1, $2, $3)',
                [searchQuery, total, req.user.id]
            );
        }

        const totalPages = Math.ceil(total / limit);

        res.json({
            query: searchQuery,
            results: searchResult.rows.map(article => ({
                id: article.id,
                title: article.title,
                summary: article.summary,
                highlight: article.highlight,
                productId: article.product_id,
                productName: article.product_name,
                productColor: article.product_color,
                authorId: article.author_id,
                authorName: article.author_name,
                authorUsername: article.author_username,
                incidentType: article.incident_type,
                severityLevel: article.severity_level,
                status: article.status,
                viewsCount: article.views_count,
                helpfulCount: article.helpful_count,
                tags: article.tags || [],
                relevanceScore: parseFloat(article.relevance_score),
                createdAt: article.created_at,
                updatedAt: article.updated_at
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
        console.error('Search error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/search/suggestions - Get search suggestions
router.get('/suggestions', [
    query('q')
        .notEmpty()
        .withMessage('Search query is required')
        .isLength({ min: 2, max: 100 })
        .withMessage('Search query must be between 2 and 100 characters'),
    query('limit').optional().isInt({ min: 1, max: 10 }).withMessage('Limit must be between 1 and 10')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const searchQuery = req.query.q.trim();
        const limit = parseInt(req.query.limit) || 5;

        // Get title suggestions using trigram similarity
        const titleSuggestions = await pool.query(
            `SELECT DISTINCT title, similarity(title, $1) as sim
             FROM knowledge_articles 
             WHERE status = 'published' 
               AND similarity(title, $1) > 0.2
             ORDER BY sim DESC 
             LIMIT $2`,
            [searchQuery, limit]
        );

        // Get tag suggestions
        const tagSuggestions = await pool.query(
            `SELECT DISTINCT unnest(tags) as tag, COUNT(*) as frequency
             FROM knowledge_articles 
             WHERE status = 'published' 
               AND $1 = ANY(tags) OR EXISTS (
                   SELECT 1 FROM unnest(tags) AS t 
                   WHERE similarity(t, $1) > 0.3
               )
             GROUP BY tag
             ORDER BY frequency DESC
             LIMIT $2`,
            [searchQuery, limit]
        );

        // Get recent popular searches
        const popularSearches = await pool.query(
            `SELECT search_query, COUNT(*) as frequency
             FROM search_analytics 
             WHERE search_query ILIKE $1
               AND search_timestamp > NOW() - INTERVAL '30 days'
             GROUP BY search_query
             ORDER BY frequency DESC
             LIMIT $2`,
            [`%${searchQuery}%`, limit]
        );

        res.json({
            query: searchQuery,
            suggestions: {
                titles: titleSuggestions.rows.map(row => ({
                    text: row.title,
                    similarity: parseFloat(row.sim)
                })),
                tags: tagSuggestions.rows.map(row => ({
                    text: row.tag,
                    frequency: parseInt(row.frequency)
                })),
                popular: popularSearches.rows.map(row => ({
                    text: row.search_query,
                    frequency: parseInt(row.frequency)
                }))
            }
        });

    } catch (error) {
        console.error('Search suggestions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/search/track-click - Track search result clicks
router.post('/track-click', authenticateToken, [
    query('q').notEmpty().withMessage('Search query is required'),
    query('articleId').isInt().withMessage('Article ID must be an integer')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const { q: searchQuery, articleId } = req.query;

        // Update search analytics with clicked article
        await pool.query(
            'INSERT INTO search_analytics (search_query, results_count, user_id, clicked_article) VALUES ($1, 1, $2, $3)',
            [searchQuery, req.user.id, parseInt(articleId)]
        );

        res.json({ message: 'Click tracked successfully' });

    } catch (error) {
        console.error('Track click error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/search/popular-tags - Get popular tags
router.get('/popular-tags', [
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const limit = parseInt(req.query.limit) || 20;

        const result = await pool.query(
            `SELECT unnest(tags) as tag, COUNT(*) as frequency
             FROM knowledge_articles 
             WHERE status = 'published' 
               AND tags IS NOT NULL 
               AND array_length(tags, 1) > 0
             GROUP BY tag
             ORDER BY frequency DESC, tag ASC
             LIMIT $1`,
            [limit]
        );

        res.json({
            tags: result.rows.map(row => ({
                name: row.tag,
                frequency: parseInt(row.frequency)
            }))
        });

    } catch (error) {
        console.error('Popular tags error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
