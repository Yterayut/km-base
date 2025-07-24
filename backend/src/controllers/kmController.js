// controllers/kmController.js - Knowledge Management Controller (Fixed for existing DB schema)
const pool = require('../config/database');
const sanitizeHtml = require('sanitize-html');
const path = require('path');
const fs = require('fs').promises;

const kmController = {
    // Get all KM entries
    async getAllKM(req, res) {
        try {
            const { category_id, search, sort = 'newest', limit = 50, offset = 0 } = req.query;
            
            let query = `
                SELECT 
                    km.*,
                    u.full_name as author_name,
                    u.email as author_email,
                    p.name as product_name,
                    p.colorCode as product_color,
                    (SELECT COUNT(*) FROM km_comments WHERE km_id = km.id) as comment_count,
                    (SELECT COUNT(*) FROM km_likes WHERE km_id = km.id) as like_count
                FROM knowledge_management km
                JOIN users u ON km.author_id = u.id
                JOIN products p ON km.category_id = p.id
                WHERE 1=1
            `;
            
            const params = [];
            let paramIndex = 1;
            
            // Filter by category (product)
            if (category_id) {
                query += ` AND km.category_id = $${paramIndex}`;
                params.push(category_id);
                paramIndex++;
            }
            
            // Search functionality
            if (search) {
                query += ` AND (
                    km.problem ILIKE $${paramIndex} OR 
                    km.cause ILIKE $${paramIndex} OR 
                    km.solution ILIKE $${paramIndex}
                )`;
                params.push(`%${search}%`);
                paramIndex++;
            }
            
            // Sorting
            switch (sort) {
                case 'oldest':
                    query += ` ORDER BY km.created_at ASC`;
                    break;
                case 'most_viewed':
                    query += ` ORDER BY km.views_count DESC`;
                    break;
                case 'most_liked':
                    query += ` ORDER BY like_count DESC`;
                    break;
                default:
                    query += ` ORDER BY km.created_at DESC`;
            }
            
            // Pagination
            query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
            params.push(parseInt(limit), parseInt(offset));
            
            const result = await pool.query(query, params);
            
            res.json({
                success: true,
                km_entries: result.rows.map(row => ({
                    id: row.id,
                    category_id: row.category_id,
                    product_name: row.product_name,
                    product_color: row.product_color,
                    problem_description: row.problem,
                    root_cause: row.cause,
                    solution: row.solution,
                    author_id: row.author_id,
                    author_name: row.author_name,
                    author_email: row.author_email,
                    status: row.status,
                    view_count: row.views_count,
                    helpful_count: row.helpful_count,
                    comment_count: row.comment_count,
                    like_count: row.like_count,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                    has_attachments: false,
                    attachment_count: 0
                })),
                count: result.rows.length,
                pagination: {
                    limit: parseInt(limit),
                    offset: parseInt(offset),
                    has_more: result.rows.length === parseInt(limit)
                }
            });
            
        } catch (error) {
            console.error('❌ Error fetching KM entries:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถดึงข้อมูล KM ได้'
            });
        }
    },

    // Get KM by ID
    async getKMById(req, res) {
        try {
            const { id } = req.params;
            
            // Get KM details
            const kmQuery = `
                SELECT 
                    km.*,
                    u.full_name as author_name,
                    u.email as author_email,
                    p.name as product_name,
                    p.colorCode as product_color,
                    (SELECT COUNT(*) FROM km_comments WHERE km_id = km.id) as comment_count,
                    (SELECT COUNT(*) FROM km_likes WHERE km_id = km.id) as like_count
                FROM knowledge_management km
                JOIN users u ON km.author_id = u.id
                JOIN products p ON km.category_id = p.id
                WHERE km.id = $1
            `;
            const kmResult = await pool.query(kmQuery, [id]);
            
            if (kmResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบ KM ที่ต้องการ'
                });
            }
            
            const km = kmResult.rows[0];
            
            // Get file attachments (if file_attachments table exists)
            let attachments = [];
            try {
                const filesQuery = `
                    SELECT * FROM file_attachments 
                    WHERE content_type = 'km' AND content_id = $1
                    ORDER BY created_at DESC
                `;
                const filesResult = await pool.query(filesQuery, [id]);
                attachments = filesResult.rows;
            } catch (error) {
                // File attachments table might not exist or be populated
                console.log('No file attachments found:', error.message);
            }
            
            // Update view count
            await pool.query(
                'UPDATE knowledge_management SET views_count = views_count + 1 WHERE id = $1',
                [id]
            );
            
            res.json({
                success: true,
                km: {
                    id: km.id,
                    category_id: km.category_id,
                    product_name: km.product_name,
                    product_color: km.product_color,
                    problem_description: km.problem,
                    root_cause: km.cause,
                    solution: km.solution,
                    author_id: km.author_id,
                    author_name: km.author_name,
                    author_email: km.author_email,
                    status: km.status,
                    view_count: km.views_count,
                    helpful_count: km.helpful_count,
                    comment_count: km.comment_count,
                    like_count: km.like_count,
                    created_at: km.created_at,
                    updated_at: km.updated_at,
                    has_attachments: attachments.length > 0,
                    attachment_count: attachments.length
                },
                attachments: attachments
            });
            
        } catch (error) {
            console.error('❌ Error fetching KM:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถดึงข้อมูล KM ได้'
            });
        }
    },

    // Create new KM entry
    async createKM(req, res) {
        try {
            const { product_id, problem_description, root_cause, solution } = req.body;
            const author_id = req.user.id;
            
            // Validate required fields
            if (!product_id || !problem_description || !root_cause || !solution) {
                return res.status(400).json({
                    success: false,
                    message: 'กรุณากรอกข้อมูลให้ครบถ้วน'
                });
            }
            
            // Sanitize input
            const sanitizedProblem = sanitizeHtml(problem_description, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            const sanitizedCause = sanitizeHtml(root_cause, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            const sanitizedSolution = sanitizeHtml(solution, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            // Insert KM entry
            const kmQuery = `
                INSERT INTO knowledge_management 
                (category_id, author_id, problem, cause, solution, status, views_count, helpful_count)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                RETURNING id
            `;
            const kmResult = await pool.query(kmQuery, [
                product_id, author_id, sanitizedProblem, sanitizedCause, sanitizedSolution, 
                'active', 0, 0
            ]);
            
            const kmId = kmResult.rows[0].id;
            
            // Handle file uploads if present
            let attachments = [];
            if (req.files && req.files.length > 0) {
                for (const file of req.files) {
                    try {
                        const attachmentQuery = `
                            INSERT INTO file_attachments 
                            (filename, stored_filename, file_path, file_size, mime_type, content_type, content_id, uploaded_by)
                            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                            RETURNING id
                        `;
                        const attachmentResult = await pool.query(attachmentQuery, [
                            file.originalname,
                            file.filename,
                            file.path,
                            file.size,
                            file.mimetype,
                            'km',
                            kmId,
                            author_id
                        ]);
                        
                        attachments.push({
                            id: attachmentResult.rows[0].id,
                            filename: file.originalname,
                            size: file.size
                        });
                    } catch (error) {
                        console.log('File attachment error (non-critical):', error.message);
                    }
                }
            }
            
            res.status(201).json({
                success: true,
                message: 'สร้าง KM สำเร็จ',
                km_id: kmId,
                attachments: attachments
            });
            
        } catch (error) {
            console.error('❌ Error creating KM:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถสร้าง KM ได้'
            });
        }
    },

    // Toggle like/unlike KM
    async toggleLike(req, res) {
        try {
            const { id } = req.params;
            const userId = req.user.id;
            
            // Check if user already liked this KM
            const existingLike = await pool.query(
                'SELECT id FROM km_likes WHERE km_id = $1 AND user_id = $2',
                [id, userId]
            );
            
            if (existingLike.rows.length > 0) {
                // Remove like (unlike)
                await pool.query(
                    'DELETE FROM km_likes WHERE km_id = $1 AND user_id = $2',
                    [id, userId]
                );
                
                // Update like count
                await pool.query(
                    'UPDATE knowledge_management SET helpful_count = helpful_count - 1 WHERE id = $1',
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
                    'INSERT INTO km_likes (km_id, user_id) VALUES ($1, $2)',
                    [id, userId]
                );
                
                // Update like count
                await pool.query(
                    'UPDATE knowledge_management SET helpful_count = helpful_count + 1 WHERE id = $1',
                    [id]
                );
                
                res.json({
                    success: true,
                    message: 'กดไลค์แล้ว',
                    action: 'liked'
                });
            }
            
        } catch (error) {
            console.error('❌ Error toggling like:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถดำเนินการได้'
            });
        }
    },

    // Get KM comments
    async getKMComments(req, res) {
        try {
            const { id } = req.params;
            
            const query = `
                SELECT 
                    kc.*,
                    u.full_name as user_name,
                    u.email as user_email
                FROM km_comments kc
                JOIN users u ON kc.user_id = u.id
                WHERE kc.km_id = $1
                ORDER BY kc.created_at DESC
            `;
            
            const result = await pool.query(query, [id]);
            
            res.json({
                success: true,
                comments: result.rows
            });
            
        } catch (error) {
            console.error('❌ Error fetching KM comments:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถดึงความคิดเห็นได้'
            });
        }
    },

    // Add KM comment
    async addKMComment(req, res) {
        try {
            const { id } = req.params;
            const { content } = req.body;
            const userId = req.user.id;
            
            if (!content || content.trim() === '') {
                return res.status(400).json({
                    success: false,
                    message: 'กรุณาใส่ความคิดเห็น'
                });
            }
            
            // Sanitize content
            const sanitizedContent = sanitizeHtml(content, {
                allowedTags: ['p', 'br', 'b', 'i', 'em', 'strong'],
                allowedAttributes: {},
                disallowedTagsMode: 'discard'
            });
            
            // Insert comment
            const insertQuery = `
                INSERT INTO km_comments (km_id, user_id, content)
                VALUES ($1, $2, $3)
                RETURNING id, created_at
            `;
            const insertResult = await pool.query(insertQuery, [id, userId, sanitizedContent]);
            
            // Get comment with user info
            const commentQuery = `
                SELECT 
                    kc.*,
                    u.full_name as user_name,
                    u.email as user_email
                FROM km_comments kc
                JOIN users u ON kc.user_id = u.id
                WHERE kc.id = $1
            `;
            const commentResult = await pool.query(commentQuery, [insertResult.rows[0].id]);
            
            res.status(201).json({
                success: true,
                message: 'เพิ่มความคิดเห็นสำเร็จ',
                comment: commentResult.rows[0]
            });
            
        } catch (error) {
            console.error('❌ Error adding KM comment:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถเพิ่มความคิดเห็นได้'
            });
        }
    },

    // Delete KM comment
    async deleteKMComment(req, res) {
        try {
            const { kmId, commentId } = req.params;
            const userId = req.user.id;
            
            // Check if comment exists and user has permission
            const commentQuery = `
                SELECT kc.*, u.role 
                FROM km_comments kc
                JOIN users u ON kc.user_id = u.id
                WHERE kc.id = $1 AND kc.km_id = $2
            `;
            const commentResult = await pool.query(commentQuery, [commentId, kmId]);
            
            if (commentResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบความคิดเห็นที่ต้องการลบ'
                });
            }
            
            const comment = commentResult.rows[0];
            
            // Check permission (author or admin)
            if (comment.user_id !== userId && req.user.role !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'คุณไม่มีสิทธิ์ลบความคิดเห็นนี้'
                });
            }
            
            // Delete comment
            await pool.query('DELETE FROM km_comments WHERE id = $1', [commentId]);
            
            res.json({
                success: true,
                message: 'ลบความคิดเห็นสำเร็จ'
            });
            
        } catch (error) {
            console.error('❌ Error deleting KM comment:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถลบความคิดเห็นได้'
            });
        }
    },

    // Download KM file
    async downloadFile(req, res) {
        try {
            const { id } = req.params;
            
            // Get file info
            const fileQuery = `
                SELECT * FROM file_attachments 
                WHERE id = $1 AND content_type = 'km'
            `;
            const fileResult = await pool.query(fileQuery, [id]);
            
            if (fileResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบไฟล์ที่ต้องการ'
                });
            }
            
            const file = fileResult.rows[0];
            const filePath = path.join(__dirname, '../..', file.file_path);
            
            // Check if file exists
            try {
                await fs.access(filePath);
            } catch (error) {
                return res.status(404).json({
                    success: false,
                    message: 'ไม่พบไฟล์ในระบบ'
                });
            }
            
            // Set headers for download
            res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
            res.setHeader('Content-Type', file.mime_type);
            
            // Send file
            res.sendFile(filePath);
            
        } catch (error) {
            console.error('❌ Error downloading file:', error);
            res.status(500).json({
                success: false,
                message: 'ไม่สามารถดาวน์โหลดไฟล์ได้'
            });
        }
    }
};

module.exports = kmController;