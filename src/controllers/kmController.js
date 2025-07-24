// controllers/kmController.js - Knowledge Management Controller (Updated for km_articles schema)
const pool = require('../config/database');
const sanitizeHtml = require('sanitize-html');

const kmController = {
    // Get all KM entries
    async getAllKM(req, res) {
        try {
            const { page = 1, limit = 20, status = 'published', category_id } = req.query;
            const offset = (page - 1) * limit;
            
            let query = `
                SELECT 
                    km.id,
                    km.title,
                    km.problem_description,
                    km.cause_analysis,
                    km.solution,
                    km.category_id,
                    km.author_id,
                    km.product_type,
                    km.status,
                    km.views_count,
                    km.likes_count,
                    km.comments_count,
                    km.is_featured,
                    km.created_at,
                    km.updated_at,
                    COALESCE(p.name, kc.name) as category_name,
                    COALESCE(p.color_code, kc.color) as category_color,
                    u.full_name as author_name,
                    u.username as author_username
                FROM km_articles km
                LEFT JOIN km_categories kc ON km.category_id = kc.id
                LEFT JOIN products p ON (
                    (kc.name = 'Carbon Footprint' AND p.name = 'Carbon Footprint') OR
                    (kc.name = 'Carbon Receipt' AND p.name = 'Carbon Receipt') OR
                    (kc.name IN ('ระบบทั่วไป', 'การใช้งาน') AND p.name = 'General')
                )
                LEFT JOIN users u ON km.author_id = u.id
                WHERE 1=1
            `;
            
            const params = [];
            let paramCount = 0;
            
            if (status) {
                paramCount++;
                query += ` AND km.status = $${paramCount}`;
                params.push(status);
            }
            
            if (category_id) {
                paramCount++;
                query += ` AND km.category_id = $${paramCount}`;
                params.push(parseInt(category_id));
            }
            
            query += `
                ORDER BY km.created_at DESC
                LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
            `;
            
            params.push(parseInt(limit), offset);
            
            console.log('🔍 KM Query:', query);
            console.log('📋 KM Params:', params);
            
            const result = await pool.query(query, params);
            
            // Get total count for pagination
            let countQuery = 'SELECT COUNT(*) FROM km_articles km WHERE 1=1';
            const countParams = [];
            let countParamCount = 0;
            
            if (status) {
                countParamCount++;
                countQuery += ` AND km.status = $${countParamCount}`;
                countParams.push(status);
            }
            
            if (category_id) {
                countParamCount++;
                countQuery += ` AND km.category_id = $${countParamCount}`;
                countParams.push(parseInt(category_id));
            }
            
            const countResult = await pool.query(countQuery, countParams);
            const total = parseInt(countResult.rows[0].count);
            
            console.log(`✅ Found ${result.rows.length} KM entries, total: ${total}`);
            
            res.json({
                success: true,
                km_entries: result.rows.map(km => ({
                    id: km.id,
                    title: km.title,
                    categoryId: km.category_id,
                    categoryName: km.category_name,
                    categoryColor: km.category_color,
                    problem: km.problem_description,
                    cause: km.cause_analysis,
                    solution: km.solution,
                    authorId: km.author_id,
                    authorName: km.author_name,
                    authorUsername: km.author_username,
                    productType: km.product_type,
                    status: km.status,
                    viewsCount: km.views_count,
                    likesCount: km.likes_count,
                    commentsCount: km.comments_count,
                    isFeatured: km.is_featured,
                    createdAt: km.created_at,
                    updatedAt: km.updated_at
                })),
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            });
        } catch (error) {
            console.error('❌ Error fetching KM entries:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูล KM' 
            });
        }
    },

    // Get KM by ID
    async getKMById(req, res) {
        try {
            const { id } = req.params;
            
            const query = `
                SELECT 
                    km.id,
                    km.title,
                    km.problem_description,
                    km.cause_analysis,
                    km.solution,
                    km.category_id,
                    km.author_id,
                    km.product_type,
                    km.status,
                    km.views_count,
                    km.likes_count,
                    km.comments_count,
                    km.is_featured,
                    km.created_at,
                    km.updated_at,
                    COALESCE(p.name, kc.name) as category_name,
                    COALESCE(p.color_code, kc.color) as category_color,
                    u.full_name as author_name,
                    u.username as author_username
                FROM km_articles km
                LEFT JOIN km_categories kc ON km.category_id = kc.id
                LEFT JOIN products p ON (
                    (kc.name = 'Carbon Footprint' AND p.name = 'Carbon Footprint') OR
                    (kc.name = 'Carbon Receipt' AND p.name = 'Carbon Receipt') OR
                    (kc.name IN ('ระบบทั่วไป', 'การใช้งาน') AND p.name = 'General')
                )
                LEFT JOIN users u ON km.author_id = u.id
                WHERE km.id = $1
            `;
            
            const result = await pool.query(query, [id]);
            
            if (result.rows.length === 0) {
                return res.status(404).json({ 
                    success: false, 
                    message: 'ไม่พบ KM ที่ต้องการ' 
                });
            }
            
            // Increment view count
            await pool.query(
                'UPDATE km_articles SET views_count = views_count + 1 WHERE id = $1',
                [id]
            );
            
            const km = result.rows[0];
            
            res.json({
                success: true,
                km_entry: {
                    id: km.id,
                    title: km.title,
                    categoryId: km.category_id,
                    categoryName: km.category_name,
                    categoryColor: km.category_color,
                    problem: km.problem_description,
                    cause: km.cause_analysis,
                    solution: km.solution,
                    authorId: km.author_id,
                    authorName: km.author_name,
                    authorUsername: km.author_username,
                    productType: km.product_type,
                    status: km.status,
                    viewsCount: km.views_count + 1,
                    likesCount: km.likes_count,
                    commentsCount: km.comments_count,
                    isFeatured: km.is_featured,
                    createdAt: km.created_at,
                    updatedAt: km.updated_at
                }
            });
        } catch (error) {
            console.error('❌ Error fetching KM entry:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการดึงข้อมูล KM' 
            });
        }
    },

    // Create new KM entry
    async createKM(req, res) {
        try {
            const {
                title,
                category_id,
                problem,
                cause,
                solution,
                product_type,
                status = 'published'
            } = req.body;
            
            const author_id = req.user.id;
            
            // Validate required fields
            if (!title || !problem || !solution) {
                return res.status(400).json({
                    success: false,
                    message: 'กรุณากรอกชื่อเรื่อง ปัญหา และวิธีแก้ไข'
                });
            }
            
            // Sanitize input to prevent XSS
            const sanitizedTitle = sanitizeHtml(title.trim(), {
                allowedTags: [],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            const sanitizedProblem = sanitizeHtml(problem, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            const sanitizedCause = cause ? sanitizeHtml(cause, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            }) : '';
            
            const sanitizedSolution = sanitizeHtml(solution, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            const query = `
                INSERT INTO km_articles (
                    title, problem_description, cause_analysis, solution, 
                    category_id, author_id, product_type, status
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                RETURNING *
            `;
            
            console.log('🔄 Creating KM with params:', {
                title: sanitizedTitle,
                problem: sanitizedProblem.substring(0, 50) + '...',
                solution: sanitizedSolution.substring(0, 50) + '...',
                category_id,
                author_id,
                product_type
            });
            
            const result = await pool.query(query, [
                sanitizedTitle,
                sanitizedProblem,
                sanitizedCause,
                sanitizedSolution,
                category_id ? parseInt(category_id) : null,
                author_id,
                product_type || null,
                status
            ]);
            
            const km = result.rows[0];
            
            console.log('✅ KM created successfully with ID:', km.id);
            
            res.status(201).json({
                success: true,
                message: 'สร้าง KM สำเร็จ',
                km_entry: {
                    id: km.id,
                    title: km.title,
                    categoryId: km.category_id,
                    problem: km.problem_description,
                    cause: km.cause_analysis,
                    solution: km.solution,
                    authorId: km.author_id,
                    productType: km.product_type,
                    status: km.status,
                    viewsCount: km.views_count,
                    likesCount: km.likes_count,
                    commentsCount: km.comments_count,
                    isFeatured: km.is_featured,
                    createdAt: km.created_at,
                    updatedAt: km.updated_at
                }
            });
        } catch (error) {
            console.error('❌ Error creating KM entry:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการสร้าง KM' 
            });
        }
    },

    // Delete KM entry
    async deleteKM(req, res) {
        try {
            const { id } = req.params;
            const userId = req.user.id;
            const userRole = req.user.role;
            
            // Check if KM exists and user has permission
            const checkQuery = 'SELECT author_id, title FROM km_articles WHERE id = $1';
            const checkResult = await pool.query(checkQuery, [id]);
            
            if (checkResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบ KM ที่ต้องการลบ'
                });
            }
            
            const { author_id: authorId, title } = checkResult.rows[0];
            
            // Check permission (author or admin)
            if (authorId !== userId && userRole !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'คุณไม่มีสิทธิ์ลบ KM นี้'
                });
            }
            
            // Delete related records first (CASCADE should handle this, but being explicit)
            await pool.query('DELETE FROM km_likes WHERE article_id = $1', [id]);
            await pool.query('DELETE FROM km_comments WHERE article_id = $1', [id]);
            
            // Delete the KM entry
            await pool.query('DELETE FROM km_articles WHERE id = $1', [id]);
            
            res.json({
                success: true,
                message: `ลบ KM "${title.substring(0, 50)}..." เรียบร้อยแล้ว`
            });
        } catch (error) {
            console.error('❌ Error deleting KM entry:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการลบ KM' 
            });
        }
    },

    // Add like to KM 
    async addKMLike(req, res) {
        try {
            const { id } = req.params;
            const userId = req.user.id;
            
            // Check if user already liked this KM
            const existingLike = await pool.query(
                'SELECT id FROM km_likes WHERE article_id = $1 AND user_id = $2',
                [id, userId]
            );
            
            if (existingLike.rows.length > 0) {
                // Remove like (unlike)
                await pool.query(
                    'DELETE FROM km_likes WHERE article_id = $1 AND user_id = $2',
                    [id, userId]
                );
                
                // Update like count
                await pool.query(
                    'UPDATE km_articles SET likes_count = likes_count - 1 WHERE id = $1',
                    [id]
                );
                
                res.json({
                    success: true,
                    message: 'ยกเลิกการกดไลค์แล้ว',
                    action: 'unliked'
                });
            } else {
                // Add like
                await pool.query(
                    'INSERT INTO km_likes (article_id, user_id) VALUES ($1, $2)',
                    [id, userId]
                );
                
                // Update like count
                await pool.query(
                    'UPDATE km_articles SET likes_count = likes_count + 1 WHERE id = $1',
                    [id]
                );
                
                res.json({
                    success: true,
                    message: 'กดไลค์เรียบร้อย',
                    action: 'liked'
                });
            }
        } catch (error) {
            console.error('❌ Error adding KM like:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการกดไลค์' 
            });
        }
    },

    // Search KM entries (simplified for existing schema)
    async searchKM(req, res) {
        try {
            const { q } = req.body;
            
            if (!q || q.trim().length < 2) {
                return res.status(400).json({
                    success: false,
                    message: 'กรุณาใส่คำค้นหาอย่างน้อย 2 ตัวอักษร'
                });
            }
            
            const query = `
                SELECT 
                    km.id,
                    km.title,
                    km.problem_description,
                    km.cause_analysis,
                    km.solution,
                    km.category_id,
                    km.author_id,
                    km.product_type,
                    km.status,
                    km.views_count,
                    km.likes_count,
                    km.comments_count,
                    km.created_at,
                    km.updated_at,
                    COALESCE(p.name, kc.name) as category_name,
                    COALESCE(p.color_code, kc.color) as category_color,
                    u.full_name as author_name,
                    u.username as author_username
                FROM km_articles km
                LEFT JOIN km_categories kc ON km.category_id = kc.id
                LEFT JOIN products p ON (
                    (kc.name = 'Carbon Footprint' AND p.name = 'Carbon Footprint') OR
                    (kc.name = 'Carbon Receipt' AND p.name = 'Carbon Receipt') OR
                    (kc.name IN ('ระบบทั่วไป', 'การใช้งาน') AND p.name = 'General')
                )
                LEFT JOIN users u ON km.author_id = u.id
                WHERE km.title ILIKE $1
                   OR km.problem_description ILIKE $1
                   OR km.cause_analysis ILIKE $1
                   OR km.solution ILIKE $1
                ORDER BY km.created_at DESC
                LIMIT 50
            `;
            
            const searchTerm = `%${q}%`;
            const result = await pool.query(query, [searchTerm]);
            
            res.json({
                success: true,
                results: result.rows.map(km => ({
                    id: km.id,
                    title: km.title,
                    categoryId: km.category_id,
                    categoryName: km.category_name,
                    categoryColor: km.category_color,
                    problem: km.problem_description,
                    cause: km.cause_analysis,
                    solution: km.solution,
                    authorId: km.author_id,
                    authorName: km.author_name,
                    authorUsername: km.author_username,
                    productType: km.product_type,
                    status: km.status,
                    viewsCount: km.views_count,
                    likesCount: km.likes_count,
                    commentsCount: km.comments_count,
                    createdAt: km.created_at,
                    updatedAt: km.updated_at
                })),
                query: q,
                count: result.rows.length
            });
        } catch (error) {
            console.error('❌ Error searching KM entries:', error);
            res.status(500).json({ 
                success: false, 
                message: 'เกิดข้อผิดพลาดในการค้นหา' 
            });
        }
    }
};

module.exports = kmController;