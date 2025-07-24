// routes/migration.js - Database migration routes
const express = require('express');
const migrationController = require('../controllers/migrationController');

const router = express.Router();

// GET /api/migration/status - Check database status
router.get('/status', migrationController.checkDatabaseStatus);

// POST /api/migration/setup-comments - Setup comment system
router.post('/setup-comments', migrationController.setupCommentSystem);

module.exports = router;