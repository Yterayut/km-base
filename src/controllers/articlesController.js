// controllers/articlesController.js - Articles management for Knowledge Base
const pool = require('../config/database');
const sanitizeHtml = require('sanitize-html');

const articlesController = {
    // Get all articles
    async getAllArticles(req, res) {
        try {
            const { page = 1, limit = 20, status = 'published', product_id, severity_level } = req.query;
            const offset = (page - 1) * limit;
            
            let query = `
                SELECT 
                    ka.id,
                    ka.title,
                    ka.content,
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
                    u.username as author_username
                FROM knowledge_articles ka
                LEFT JOIN products p ON ka.product_id = p.id
                LEFT JOIN users u ON ka.author_id = u.id
                WHERE 1=1
            `;
            
            const params = [];
            let paramCount = 0;
            
            if (status) {
                paramCount++;
                query += ` AND ka.status = $${paramCount}`;
                params.push(status);
            }
            
            if (product_id) {
                paramCount++;
                query += ` AND ka.product_id = $${paramCount}`;
                params.push(parseInt(product_id));
            }
            
            if (severity_level) {
                paramCount++;
                query += ` AND ka.severity_level = $${paramCount}`;
                params.push(severity_level);
            }
            
            query += `
                ORDER BY ka.created_at DESC
                LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
            `;
            
            params.push(parseInt(limit), offset);
            
            const result = await pool.query(query, params);
            
            // Get total count for pagination
            let countQuery = 'SELECT COUNT(*) FROM knowledge_articles ka WHERE 1=1';
            const countParams = [];
            let countParamCount = 0;
            
            if (status) {
                countParamCount++;
                countQuery += ` AND ka.status = $${countParamCount}`;
                countParams.push(status);
            }
            
            if (product_id) {
                countParamCount++;
                countQuery += ` AND ka.product_id = $${countParamCount}`;
                countParams.push(parseInt(product_id));
            }
            
            if (severity_level) {
                countParamCount++;
                countQuery += ` AND ka.severity_level = $${countParamCount}`;
                countParams.push(severity_level);
            }
            
            const countResult = await pool.query(countQuery, countParams);
            const total = parseInt(countResult.rows[0].count);
            
            res.json({
                success: true,
                articles: result.rows.map(article => ({
                    id: article.id,
                    title: article.title,
                    summary: article.summary,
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
                    createdAt: article.created_at,
                    updatedAt: article.updated_at
                })),
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            });
        } catch (error) {
            console.error('Error fetching articles:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูลบทความ' 
            });
        }
    },

    // Get article by ID
    async getArticleById(req, res) {
        try {
            const { id } = req.params;
            
            const query = `
                SELECT 
                    ka.id,
                    ka.title,
                    ka.content,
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
                    u.username as author_username
                FROM knowledge_articles ka
                LEFT JOIN products p ON ka.product_id = p.id
                LEFT JOIN users u ON ka.author_id = u.id
                WHERE ka.id = $1
            `;
            
            const result = await pool.query(query, [id]);
            
            if (result.rows.length === 0) {
                return res.status(404).json({ 
                    success: false, 
                    message: 'ไม่พบบทความที่ต้องการ' 
                });
            }
            
            // Increment view count
            await pool.query(
                'UPDATE knowledge_articles SET views_count = views_count + 1 WHERE id = $1',
                [id]
            );
            
            const article = result.rows[0];
            
            res.json({
                success: true,
                article: {
                    id: article.id,
                    title: article.title,
                    content: article.content,
                    summary: article.summary,
                    productId: article.product_id,
                    productName: article.product_name,
                    productColor: article.product_color,
                    authorId: article.author_id,
                    authorName: article.author_name,
                    authorUsername: article.author_username,
                    incidentType: article.incident_type,
                    severityLevel: article.severity_level,
                    status: article.status,
                    viewsCount: article.views_count + 1, // Include the increment
                    helpfulCount: article.helpful_count,
                    tags: article.tags || [],
                    createdAt: article.created_at,
                    updatedAt: article.updated_at
                }
            });
        } catch (error) {
            console.error('Error fetching article:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูลบทความ' 
            });
        }
    },

    // Create new article
    async createArticle(req, res) {
        try {
            const {
                title,
                content,
                summary,
                product_id,
                incident_type,
                severity_level = 'medium',
                tags = [],
                status = 'published'
            } = req.body;
            
            const author_id = req.user.id;
            
            // Validate required fields
            if (!title || !content) {
                return res.status(400).json({
                    success: false,
                    message: 'กรุณากรอกหัวข้อและเนื้อหาบทความ'
                });
            }
            
            // Sanitize article content to prevent XSS
            const sanitizedTitle = sanitizeHtml(title, {
                allowedTags: [],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            const sanitizedContent = sanitizeHtml(content, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            const sanitizedSummary = summary ? sanitizeHtml(summary, {
                allowedTags: [],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            }) : summary;
            
            const query = `
                INSERT INTO knowledge_articles (
                    title, content, summary, product_id, author_id, 
                    incident_type, severity_level, tags, status
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                RETURNING *
            `;
            
            const result = await pool.query(query, [
                sanitizedTitle,
                sanitizedContent,
                sanitizedSummary,
                product_id ? parseInt(product_id) : null,
                author_id,
                incident_type,
                severity_level,
                Array.isArray(tags) ? tags : [],
                status
            ]);
            
            const article = result.rows[0];
            
            res.status(201).json({
                success: true,
                message: 'สร้างบทความสำเร็จ',
                article: {
                    id: article.id,
                    title: article.title,
                    content: article.content,
                    summary: article.summary,
                    productId: article.product_id,
                    authorId: article.author_id,
                    incidentType: article.incident_type,
                    severityLevel: article.severity_level,
                    status: article.status,
                    viewsCount: article.views_count,
                    helpfulCount: article.helpful_count,
                    tags: article.tags || [],
                    createdAt: article.created_at,
                    updatedAt: article.updated_at
                }
            });
        } catch (error) {
            console.error('Error creating article:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการสร้างบทความ' 
            });
        }
    },

    // Create new article (demo version without auth)
    async createArticleDemo(req, res) {
        try {
            const {
                title,
                content,
                summary,
                product_id,
                incident_type,
                severity_level = 'medium',
                tags = [],
                status = 'published'
            } = req.body;
            
            // Use default demo user (admin)
            const author_id = 1; // Assuming admin user has ID 1
            
            // Validate required fields
            if (!title || !content) {
                return res.status(400).json({
                    success: false,
                    message: 'กรุณากรอกหัวข้อและเนื้อหาบทความ'
                });
            }
            
            // Sanitize article content to prevent XSS
            const sanitizedTitle = sanitizeHtml(title, {
                allowedTags: [],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            const sanitizedContent = sanitizeHtml(content, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            const sanitizedSummary = summary ? sanitizeHtml(summary, {
                allowedTags: [],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            }) : summary;
            
            const query = `
                INSERT INTO knowledge_articles (
                    title, content, summary, product_id, author_id, 
                    incident_type, severity_level, tags, status
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                RETURNING *
            `;
            
            const result = await pool.query(query, [
                sanitizedTitle,
                sanitizedContent,
                sanitizedSummary,
                product_id ? parseInt(product_id) : null,
                author_id,
                incident_type,
                severity_level,
                Array.isArray(tags) ? tags : [],
                status
            ]);
            
            const article = result.rows[0];
            
            res.status(201).json({
                success: true,
                message: 'สร้างบทความสำเร็จ',
                article: {
                    id: article.id,
                    title: article.title,
                    content: article.content,
                    summary: article.summary,
                    productId: article.product_id,
                    authorId: article.author_id,
                    incidentType: article.incident_type,
                    severityLevel: article.severity_level,
                    status: article.status,
                    viewsCount: article.views_count,
                    helpfulCount: article.helpful_count,
                    tags: article.tags || [],
                    createdAt: article.created_at,
                    updatedAt: article.updated_at
                }
            });
        } catch (error) {
            console.error('Error creating article (demo):', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการสร้างบทความ' 
            });
        }
    },

    // Like article (demo version without auth)
    async likeArticle(req, res) {
        try {
            const { id } = req.params;
            
            // Check if article exists
            const checkQuery = 'SELECT id, helpful_count FROM knowledge_articles WHERE id = $1';
            const checkResult = await pool.query(checkQuery, [id]);
            
            if (checkResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบบทความที่ต้องการ'
                });
            }
            
            // Increment helpful count
            const updateQuery = `
                UPDATE knowledge_articles 
                SET helpful_count = helpful_count + 1 
                WHERE id = $1 
                RETURNING helpful_count
            `;
            
            const result = await pool.query(updateQuery, [id]);
            const newCount = result.rows[0].helpful_count;
            
            res.json({
                success: true,
                message: 'ขอบคุณสำหรับการให้คะแนน',
                newCount: newCount
            });
        } catch (error) {
            console.error('Error liking article:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการให้คะแนน' 
            });
        }
    },

    // Update article
    async updateArticle(req, res) {
        try {
            const { id } = req.params;
            const {
                title,
                content,
                summary,
                product_id,
                incident_type,
                severity_level,
                tags,
                status
            } = req.body;
            
            const userId = req.user.id;
            const userRole = req.user.role;
            
            // Check if article exists and user has permission
            const checkQuery = 'SELECT author_id FROM knowledge_articles WHERE id = $1';
            const checkResult = await pool.query(checkQuery, [id]);
            
            if (checkResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบบทความที่ต้องการแก้ไข'
                });
            }
            
            const authorId = checkResult.rows[0].author_id;
            
            // Check permission (author or admin)
            if (authorId !== userId && userRole !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'คุณไม่มีสิทธิ์แก้ไขบทความนี้'
                });
            }
            
            const updateQuery = `
                UPDATE knowledge_articles 
                SET title = $1, content = $2, summary = $3, product_id = $4,
                    incident_type = $5, severity_level = $6, tags = $7, 
                    status = $8, updated_at = CURRENT_TIMESTAMP
                WHERE id = $9
                RETURNING *
            `;
            
            const result = await pool.query(updateQuery, [
                title,
                content,
                summary,
                product_id ? parseInt(product_id) : null,
                incident_type,
                severity_level,
                Array.isArray(tags) ? tags : [],
                status,
                id
            ]);
            
            const article = result.rows[0];
            
            res.json({
                success: true,
                message: 'แก้ไขบทความสำเร็จ',
                article: {
                    id: article.id,
                    title: article.title,
                    content: article.content,
                    summary: article.summary,
                    productId: article.product_id,
                    authorId: article.author_id,
                    incidentType: article.incident_type,
                    severityLevel: article.severity_level,
                    status: article.status,
                    viewsCount: article.views_count,
                    helpfulCount: article.helpful_count,
                    tags: article.tags || [],
                    createdAt: article.created_at,
                    updatedAt: article.updated_at
                }
            });
        } catch (error) {
            console.error('Error updating article:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการแก้ไขบทความ' 
            });
        }
    },

    // Delete article
    async deleteArticle(req, res) {
        try {
            const { id } = req.params;
            const userId = req.user.id;
            const userRole = req.user.role;
            
            // Check if article exists and user has permission
            const checkQuery = 'SELECT author_id, title FROM knowledge_articles WHERE id = $1';
            const checkResult = await pool.query(checkQuery, [id]);
            
            if (checkResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบบทความที่ต้องการลบ'
                });
            }
            
            const { author_id: authorId, title } = checkResult.rows[0];
            
            // Check permission (author or admin)
            if (authorId !== userId && userRole !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'คุณไม่มีสิทธิ์ลบบทความนี้'
                });
            }
            
            // Delete related records first
            await pool.query('DELETE FROM article_feedback WHERE article_id = $1', [id]);
            await pool.query('DELETE FROM article_attachments WHERE article_id = $1', [id]);
            
            // Delete the article
            await pool.query('DELETE FROM knowledge_articles WHERE id = $1', [id]);
            
            res.json({
                success: true,
                message: `ลบบทความ "${title}" เรียบร้อยแล้ว`
            });
        } catch (error) {
            console.error('Error deleting article:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการลบบทความ' 
            });
        }
    },

    // Add feedback to article
    async addFeedback(req, res) {
        try {
            const { id } = req.params;
            const { feedback_type, comment } = req.body;
            const userId = req.user.id;
            
            // Validate feedback type
            if (!['helpful', 'not_helpful'].includes(feedback_type)) {
                return res.status(400).json({
                    success: false,
                    message: 'ประเภทความคิดเห็นไม่ถูกต้อง'
                });
            }
            
            // Check if user already gave feedback
            const existingFeedback = await pool.query(
                'SELECT id FROM article_feedback WHERE article_id = $1 AND user_id = $2',
                [id, userId]
            );
            
            if (existingFeedback.rows.length > 0) {
                // Update existing feedback
                await pool.query(
                    'UPDATE article_feedback SET feedback_type = $1, comment = $2 WHERE article_id = $3 AND user_id = $4',
                    [feedback_type, comment, id, userId]
                );
            } else {
                // Insert new feedback
                await pool.query(
                    'INSERT INTO article_feedback (article_id, user_id, feedback_type, comment) VALUES ($1, $2, $3, $4)',
                    [id, userId, feedback_type, comment]
                );
            }
            
            // Update helpful count if feedback is helpful
            if (feedback_type === 'helpful') {
                await pool.query(
                    'UPDATE knowledge_articles SET helpful_count = helpful_count + 1 WHERE id = $1',
                    [id]
                );
            }
            
            res.json({
                success: true,
                message: 'ขอบคุณสำหรับความคิดเห็น'
            });
        } catch (error) {
            console.error('Error adding feedback:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการส่งความคิดเห็น' 
            });
        }
    },

    // Get comments for article
    async getComments(req, res) {
        try {
            const { id } = req.params;
            
            // First check if article exists
            const articleCheck = await pool.query('SELECT id FROM knowledge_articles WHERE id = $1', [id]);
            if (articleCheck.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบบทความ'
                });
            }
            
            // Check if comments table exists
            const tableCheck = await pool.query(`
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_name = 'article_comments'
                )
            `);
            
            if (!tableCheck.rows[0].exists) {
                // Table doesn't exist yet, return empty comments
                return res.json({
                    success: true,
                    data: [],
                    message: 'ระบบความคิดเห็นกำลังเตรียมพร้อม'
                });
            }
            
            const query = `
                SELECT 
                    c.id,
                    c.content,
                    c.created_at,
                    c.updated_at,
                    c.user_id,
                    u.full_name as user_name,
                    u.username
                FROM article_comments c
                LEFT JOIN users u ON c.user_id = u.id
                WHERE c.article_id = $1
                ORDER BY c.created_at ASC
            `;
            
            const result = await pool.query(query, [id]);
            
            res.json({
                success: true,
                data: result.rows
            });
        } catch (error) {
            console.error('Error getting comments:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการโหลดความคิดเห็น' 
            });
        }
    },

    // Add comment to article
    async addComment(req, res) {
        try {
            const { id } = req.params;
            const { content } = req.body;
            const userId = req.user.id;
            
            // Sanitize comment content to prevent XSS
            const sanitizedContent = sanitizeHtml(content, {
                allowedTags: ['b', 'i', 'em', 'strong', 'p', 'br'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            // Check if article exists
            const checkQuery = 'SELECT id FROM knowledge_articles WHERE id = $1';
            const checkResult = await pool.query(checkQuery, [id]);
            
            if (checkResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบบทความที่ต้องการแสดงความคิดเห็น'
                });
            }
            
            // Check if comments table exists
            const tableCheck = await pool.query(`
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_name = 'article_comments'
                )
            `);
            
            if (!tableCheck.rows[0].exists) {
                return res.status(503).json({
                    success: false,
                    message: 'ระบบความคิดเห็นยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ'
                });
            }
            
            // Insert comment
            const insertQuery = `
                INSERT INTO article_comments (article_id, user_id, content, created_at)
                VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
                RETURNING id, content, created_at
            `;
            
            const result = await pool.query(insertQuery, [id, userId, sanitizedContent]);
            const comment = result.rows[0];
            
            // Get user info for response
            const userQuery = 'SELECT full_name, username FROM users WHERE id = $1';
            const userResult = await pool.query(userQuery, [userId]);
            const user = userResult.rows[0];
            
            res.json({
                success: true,
                message: 'ส่งความคิดเห็นสำเร็จ',
                data: {
                    id: comment.id,
                    content: comment.content,
                    created_at: comment.created_at,
                    user_name: user.full_name,
                    username: user.username
                }
            });
        } catch (error) {
            console.error('Error adding comment:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการส่งความคิดเห็น' 
            });
        }
    },

    // Delete comment
    async deleteComment(req, res) {
        try {
            const { articleId, commentId } = req.params;
            const userId = req.user.id;
            const userRole = req.user.role;
            
            // Check if comments table exists
            const tableCheck = await pool.query(`
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_name = 'article_comments'
                )
            `);
            
            if (!tableCheck.rows[0].exists) {
                return res.status(503).json({
                    success: false,
                    message: 'ระบบความคิดเห็นยังไม่พร้อมใช้งาน'
                });
            }
            
            // Check if comment exists and get user info
            const checkQuery = `
                SELECT c.user_id, c.content, u.full_name 
                FROM article_comments c
                LEFT JOIN users u ON c.user_id = u.id
                WHERE c.id = $1 AND c.article_id = $2
            `;
            const checkResult = await pool.query(checkQuery, [commentId, articleId]);
            
            if (checkResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบความคิดเห็นที่ต้องการลบ'
                });
            }
            
            const { user_id: commentUserId, content, full_name } = checkResult.rows[0];
            
            // Check permission (comment owner or admin)
            if (commentUserId !== userId && userRole !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'คุณไม่มีสิทธิ์ลบความคิดเห็นนี้'
                });
            }
            
            // Delete the comment
            await pool.query('DELETE FROM article_comments WHERE id = $1', [commentId]);
            
            res.json({
                success: true,
                message: `ลบความคิดเห็นของ "${full_name}" เรียบร้อยแล้ว`
            });
        } catch (error) {
            console.error('Error deleting comment:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการลบความคิดเห็น' 
            });
        }
    }
};

module.exports = articlesController;