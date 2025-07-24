// routes/km.js - Knowledge Management Routes
const express = require('express');
const router = express.Router();
const kmController = require('../controllers/kmController');
const { authMiddleware } = require('../middleware/auth');

// Public routes (no authentication required)
router.get('/', kmController.getAllKM);
router.get('/:id', kmController.getKMById);
router.post('/search', kmController.searchKM);

// Protected routes (authentication required)
router.post('/', authMiddleware, kmController.createKM);
router.delete('/:id', authMiddleware, kmController.deleteKM);
router.post('/:id/like', authMiddleware, kmController.addKMLike);

module.exports = router;
