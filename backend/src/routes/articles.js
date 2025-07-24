// routes/articles.js - Knowledge articles routes
const express = require('express');
const { body, validationResult } = require('express-validator');
const { authenticateToken, requireEditor, requireAdmin } = require('../middleware/auth');
const articlesController = require('../controllers/articlesController');

const router = express.Router();

// Validation rules for articles
const articleValidation = [
    body('title')
        .isLength({ min: 5, max: 255 })
        .withMessage('หัวข้อต้องมีความยาว 5-255 ตัวอักษร'),
    body('content')
        .isLength({ min: 3 })
        .withMessage('เนื้อหาต้องมีความยาวอย่างน้อย 3 ตัวอักษร'),
    body('summary')
        .optional()
        .isLength({ max: 500 })
        .withMessage('สรุปต้องมีความยาวไม่เกิน 500 ตัวอักษร'),
    body('product_id')
        .optional({ nullable: true })
        .custom((value) => {
            if (value === null || value === undefined || value === '') {
                return true;
            }
            if (!Number.isInteger(Number(value))) {
                throw new Error('Product ID ต้องเป็นตัวเลข');
            }
            return true;
        }),
    body('severity_level')
        .optional()
        .isIn(['low', 'medium', 'high', 'critical'])
        .withMessage('ระดับความสำคัญต้องเป็น: low, medium, high, หรือ critical'),
    body('tags')
        .optional()
        .isArray()
        .withMessage('Tags ต้องเป็น array'),
    body('status')
        .optional()
        .isIn(['draft', 'published', 'archived'])
        .withMessage('สถานะต้องเป็น: draft, published, หรือ archived')
];

// GET /api/articles - Get all articles (public)
router.get('/', articlesController.getAllArticles);

// GET /api/articles/:id - Get article by ID (public)
router.get('/:id', articlesController.getArticleById);

// POST /api/articles - Create new article (authenticated users)
router.post('/', 
    authenticateToken, 
    articleValidation, 
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'ข้อมูลไม่ถูกต้อง',
                errors: errors.array()
            });
        }
        next();
    },
    articlesController.createArticle
);

// POST /api/articles/demo - Create new article without authentication (demo only)
router.post('/demo', 
    articleValidation, 
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'ข้อมูลไม่ถูกต้อง',
                errors: errors.array()
            });
        }
        next();
    },
    articlesController.createArticleDemo
);

// POST /api/articles/:id/like - Like article without authentication (demo only)
router.post('/:id/like', articlesController.likeArticle);

// PUT /api/articles/:id - Update article (author or admin)
router.put('/:id', 
    authenticateToken, 
    articleValidation, 
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'ข้อมูลไม่ถูกต้อง',
                errors: errors.array()
            });
        }
        next();
    },
    articlesController.updateArticle
);

// DELETE /api/articles/:id - Delete article (author or admin)
router.delete('/:id', authenticateToken, articlesController.deleteArticle);

// GET /api/articles/:id/comments - Get comments for article (public)
router.get('/:id/comments', articlesController.getComments);

// POST /api/articles/:id/comments - Add comment to article (authenticated users)
router.post('/:id/comments', 
    authenticateToken,
    [
        body('content')
            .isLength({ min: 1, max: 1000 })
            .withMessage('ความคิดเห็นต้องมีความยาว 1-1000 ตัวอักษร')
    ],
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'ข้อมูลไม่ถูกต้อง',
                errors: errors.array()
            });
        }
        next();
    },
    articlesController.addComment
);

// DELETE /api/articles/:articleId/comments/:commentId - Delete comment (comment owner or admin)
router.delete('/:articleId/comments/:commentId', authenticateToken, articlesController.deleteComment);

// POST /api/articles/:id/feedback - Add feedback to article (authenticated users)
router.post('/:id/feedback', 
    authenticateToken,
    [
        body('feedback_type')
            .isIn(['helpful', 'not_helpful'])
            .withMessage('ประเภทความคิดเห็นต้องเป็น helpful หรือ not_helpful'),
        body('comment')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('ความคิดเห็นต้องมีความยาวไม่เกิน 1000 ตัวอักษร')
    ],
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'ข้อมูลไม่ถูกต้อง',
                errors: errors.array()
            });
        }
        next();
    },
    articlesController.addFeedback
);

module.exports = router;