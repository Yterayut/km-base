// controllers/migrationController.js - Database migration controller
const pool = require('../config/database');

const migrationController = {
    // Setup database schema for comment system
    async setupCommentSystem(req, res) {
        try {
            console.log('Starting comment system database migration...');
            
            // SQL commands to create tables and indexes
            const migrations = [
                // 1. Create article_comments table
                `CREATE TABLE IF NOT EXISTS article_comments (
                    id SERIAL PRIMARY KEY,
                    article_id INTEGER NOT NULL REFERENCES knowledge_articles(id) ON DELETE CASCADE,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    content TEXT NOT NULL,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                )`,
                
                // 2. Create indexes for performance
                `CREATE INDEX IF NOT EXISTS idx_article_comments_article_id ON article_comments(article_id)`,
                `CREATE INDEX IF NOT EXISTS idx_article_comments_user_id ON article_comments(user_id)`,
                `CREATE INDEX IF NOT EXISTS idx_article_comments_created_at ON article_comments(created_at)`,
                
                // 3. Add comments_count column to knowledge_articles if not exists
                `DO $$ 
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                  WHERE table_name = 'knowledge_articles' 
                                  AND column_name = 'comments_count') THEN
                        ALTER TABLE knowledge_articles ADD COLUMN comments_count INTEGER DEFAULT 0;
                    END IF;
                END $$`,
                
                // 4. Update existing articles with comment count
                `UPDATE knowledge_articles 
                SET comments_count = (
                    SELECT COUNT(*) 
                    FROM article_comments 
                    WHERE article_comments.article_id = knowledge_articles.id
                ) WHERE comments_count IS NULL`
            ];
            
            const results = [];
            
            // Execute each migration
            for (let i = 0; i < migrations.length; i++) {
                const sql = migrations[i];
                console.log(`Executing migration ${i + 1}/${migrations.length}...`);
                
                try {
                    await pool.query(sql);
                    results.push({
                        step: i + 1,
                        status: 'success',
                        description: getMigrationDescription(i)
                    });
                    console.log(`✅ Migration ${i + 1} completed`);
                } catch (error) {
                    console.error(`❌ Migration ${i + 1} failed:`, error.message);
                    results.push({
                        step: i + 1,
                        status: 'error',
                        description: getMigrationDescription(i),
                        error: error.message
                    });
                }
            }
            
            // Verify table creation
            const verifyQuery = `
                SELECT table_name 
                FROM information_schema.tables 
                WHERE table_name = 'article_comments'
            `;
            const verifyResult = await pool.query(verifyQuery);
            const tableExists = verifyResult.rows.length > 0;
            
            // Check column existence
            const columnQuery = `
                SELECT column_name 
                FROM information_schema.columns 
                WHERE table_name = 'knowledge_articles' 
                AND column_name = 'comments_count'
            `;
            const columnResult = await pool.query(columnQuery);
            const columnExists = columnResult.rows.length > 0;
            
            res.json({
                success: true,
                message: 'Database migration for comment system completed',
                results: results,
                verification: {
                    article_comments_table: tableExists,
                    comments_count_column: columnExists
                },
                timestamp: new Date().toISOString()
            });
            
        } catch (error) {
            console.error('Migration error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to setup comment system',
                error: error.message,
                timestamp: new Date().toISOString()
            });
        }
    },

    // Check database status
    async checkDatabaseStatus(req, res) {
        try {
            // Check if comment table exists
            const tableCheck = await pool.query(`
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_name = 'article_comments'
                )
            `);
            
            // Check if comments_count column exists
            const columnCheck = await pool.query(`
                SELECT EXISTS (
                    SELECT FROM information_schema.columns 
                    WHERE table_name = 'knowledge_articles' 
                    AND column_name = 'comments_count'
                )
            `);
            
            // Get table info if exists
            let tableInfo = null;
            if (tableCheck.rows[0].exists) {
                const infoQuery = await pool.query(`
                    SELECT 
                        COUNT(*) as total_comments,
                        COUNT(DISTINCT article_id) as articles_with_comments,
                        COUNT(DISTINCT user_id) as users_who_commented
                    FROM article_comments
                `);
                tableInfo = infoQuery.rows[0];
            }
            
            res.json({
                success: true,
                database_status: {
                    comment_table_exists: tableCheck.rows[0].exists,
                    comments_count_column_exists: columnCheck.rows[0].exists,
                    comment_statistics: tableInfo
                },
                recommendations: getRecommendations(tableCheck.rows[0].exists, columnCheck.rows[0].exists),
                timestamp: new Date().toISOString()
            });
            
        } catch (error) {
            console.error('Database status check error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to check database status',
                error: error.message,
                timestamp: new Date().toISOString()
            });
        }
    }
};

function getMigrationDescription(step) {
    const descriptions = [
        'Create article_comments table',
        'Create index on article_id',
        'Create index on user_id', 
        'Create index on created_at',
        'Add comments_count column to knowledge_articles',
        'Update existing articles with comment counts'
    ];
    return descriptions[step] || `Migration step ${step + 1}`;
}

function getRecommendations(tableExists, columnExists) {
    const recommendations = [];
    
    if (!tableExists) {
        recommendations.push('Run migration to create article_comments table');
    }
    
    if (!columnExists) {
        recommendations.push('Add comments_count column to knowledge_articles table');
    }
    
    if (tableExists && columnExists) {
        recommendations.push('Comment system is fully configured and ready to use');
    }
    
    return recommendations;
}

module.exports = migrationController;