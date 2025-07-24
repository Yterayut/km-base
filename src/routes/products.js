// routes/products.js - Products management routes
const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Validation rules
const productValidation = [
    body('name')
        .isLength({ min: 2, max: 100 })
        .withMessage('Product name must be between 2 and 100 characters'),
    body('description')
        .optional()
        .isLength({ max: 500 })
        .withMessage('Description must not exceed 500 characters'),
    body('colorCode')
        .optional()
        .matches(/^#[0-9A-Fa-f]{6}$/)
        .withMessage('Color code must be a valid hex color (e.g., #FF0000)'),
    body('iconUrl')
        .optional()
        .isURL()
        .withMessage('Icon URL must be a valid URL')
];

// GET /api/products - Get all products
router.get('/', async (req, res) => {
    try {
        const includeInactive = req.query.includeInactive === 'true';
        const whereClause = includeInactive ? '' : 'WHERE is_active = true';

        const query = `
            SELECT 
                p.*,
                COUNT(ka.id) as article_count,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_count
            FROM products p
            LEFT JOIN knowledge_articles ka ON p.id = ka.product_id
            ${whereClause}
            GROUP BY p.id
            ORDER BY p.name ASC
        `;

        const result = await pool.query(query);

        res.json({
            products: result.rows.map(product => ({
                id: product.id,
                name: product.name,
                description: product.description,
                iconUrl: product.icon_url,
                colorCode: product.color_code,
                isActive: product.is_active,
                articleCount: parseInt(product.article_count) || 0,
                publishedCount: parseInt(product.published_count) || 0,
                createdAt: product.created_at,
                updatedAt: product.updated_at
            }))
        });

    } catch (error) {
        console.error('Get products error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/products/:id - Get product by ID
router.get('/:id', async (req, res) => {
    try {
        const productId = parseInt(req.params.id);
        
        if (isNaN(productId)) {
            return res.status(400).json({ error: 'Invalid product ID' });
        }

        const result = await pool.query(
            `SELECT 
                p.*,
                COUNT(ka.id) as article_count,
                COUNT(CASE WHEN ka.status = 'published' THEN 1 END) as published_count,
                COUNT(CASE WHEN ka.status = 'draft' THEN 1 END) as draft_count
             FROM products p
             LEFT JOIN knowledge_articles ka ON p.id = ka.product_id
             WHERE p.id = $1
             GROUP BY p.id`,
            [productId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Product not found' });
        }

        const product = result.rows[0];

        res.json({
            product: {
                id: product.id,
                name: product.name,
                description: product.description,
                iconUrl: product.icon_url,
                colorCode: product.color_code,
                isActive: product.is_active,
                statistics: {
                    totalArticles: parseInt(product.article_count) || 0,
                    publishedArticles: parseInt(product.published_count) || 0,
                    draftArticles: parseInt(product.draft_count) || 0
                },
                createdAt: product.created_at,
                updatedAt: product.updated_at
            }
        });

    } catch (error) {
        console.error('Get product by ID error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/products - Create new product (admin only)
router.post('/', authenticateToken, requireAdmin, productValidation, async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const { name, description, iconUrl, colorCode } = req.body;

        const result = await pool.query(
            `INSERT INTO products (name, description, icon_url, color_code) 
             VALUES ($1, $2, $3, $4) 
             RETURNING *`,
            [name, description || null, iconUrl || null, colorCode || '#0066cc']
        );

        const product = result.rows[0];

        res.status(201).json({
            message: 'Product created successfully',
            product: {
                id: product.id,
                name: product.name,
                description: product.description,
                iconUrl: product.icon_url,
                colorCode: product.color_code,
                isActive: product.is_active,
                createdAt: product.created_at,
                updatedAt: product.updated_at
            }
        });

    } catch (error) {
        console.error('Create product error:', error);
        
        if (error.code === '23505') { // Unique violation
            return res.status(409).json({ error: 'Product name already exists' });
        }
        
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/products/:id - Update product (admin only)
router.put('/:id', authenticateToken, requireAdmin, productValidation, async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors.array() 
            });
        }

        const { id } = req.params;
        const { name, description, iconUrl, colorCode, isActive } = req.body;

        const result = await pool.query(
            `UPDATE products 
             SET name = $1, description = $2, icon_url = $3, color_code = $4, 
                 is_active = $5, updated_at = NOW()
             WHERE id = $6
             RETURNING *`,
            [name, description || null, iconUrl || null, colorCode || '#0066cc', 
             isActive !== undefined ? isActive : true, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Product not found' });
        }

        const product = result.rows[0];

        res.json({
            message: 'Product updated successfully',
            product: {
                id: product.id,
                name: product.name,
                description: product.description,
                iconUrl: product.icon_url,
                colorCode: product.color_code,
                isActive: product.is_active,
                createdAt: product.created_at,
                updatedAt: product.updated_at
            }
        });

    } catch (error) {
        console.error('Update product error:', error);
        
        if (error.code === '23505') { // Unique violation
            return res.status(409).json({ error: 'Product name already exists' });
        }
        
        res.status(500).json({ error: 'Internal server error' });
    }
});

// DELETE /api/products/:id - Delete product (admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        
        const { id } = req.params;

        // Check if product exists
        const productCheck = await client.query(
            'SELECT id, name FROM products WHERE id = $1',
            [id]
        );

        if (productCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Product not found' });
        }

        const product = productCheck.rows[0];

        // Check for related articles
        const articlesCheck = await client.query(
            'SELECT COUNT(*) as count FROM knowledge_articles WHERE product_id = $1',
            [id]
        );

        const articleCount = parseInt(articlesCheck.rows[0].count);

        if (articleCount > 0) {
            // Option 1: Prevent deletion if has articles
            await client.query('ROLLBACK');
            return res.status(409).json({ 
                error: 'Cannot delete product with existing articles',
                details: `Product "${product.name}" has ${articleCount} article(s). Delete articles first.`
            });
            
            // Option 2: Delete related articles (uncomment if you want this behavior)
            // await client.query('DELETE FROM knowledge_articles WHERE product_id = $1', [id]);
        }

        // Delete the product
        await client.query('DELETE FROM products WHERE id = $1', [id]);

        await client.query('COMMIT');

        res.json({
            message: 'Product deleted successfully',
            deletedProduct: {
                id: product.id,
                name: product.name
            }
        });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Delete product error:', error);
        res.status(500).json({ error: 'Internal server error' });
    } finally {
        client.release();
    }
});

module.exports = router;