// routes/km.js - Knowledge Management Routes with File Upload (Fixed)
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const kmController = require('../controllers/kmController');
const { authMiddleware } = require('../middleware/auth');

// File upload configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const type = 'km';
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const dir = `uploads/${type}/${year}/${month}`;
        
        // Create directory if not exists
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const timestamp = Date.now();
        const ext = path.extname(file.originalname);
        const name = path.basename(file.originalname, ext);
        const filename = `km_${timestamp}_${name}${ext}`;
        cb(null, filename);
    }
});

const upload = multer({
    storage: storage,
    limits: { 
        fileSize: 10 * 1024 * 1024, // 10MB
        files: 5 // Maximum 5 files
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|xls|xlsx|txt/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('ประเภทไฟล์ไม่ได้รับอนุญาต'));
        }
    }
});

// ==========================================
// KM Main Routes
// ==========================================

// GET /api/km - Get all KM entries
router.get('/', kmController.getAllKM);

// GET /api/km/:id - Get single KM entry
router.get('/:id', kmController.getKMById);

// POST /api/km - Create new KM entry (with file upload)
router.post('/', authMiddleware, upload.array('files', 5), kmController.createKM);

// POST /api/km/:id/like - Toggle like/unlike KM
router.post('/:id/like', authMiddleware, kmController.toggleLike);

// ==========================================
// KM Comments Routes
// ==========================================

// GET /api/km/:id/comments - Get KM comments
router.get('/:id/comments', kmController.getKMComments);

// POST /api/km/:id/comments - Add KM comment
router.post('/:id/comments', authMiddleware, kmController.addKMComment);

// DELETE /api/km/:kmId/comments/:commentId - Delete KM comment
router.delete('/:kmId/comments/:commentId', authMiddleware, kmController.deleteKMComment);

// ==========================================
// File Management Routes
// ==========================================

// GET /api/km/files/:id - Download file
router.get('/files/:id', kmController.downloadFile);

// ==========================================
// Error Handling Middleware
// ==========================================

// Handle multer errors
router.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: 'ขนาดไฟล์ใหญ่เกินไป (สูงสุด 10MB)'
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                success: false,
                message: 'จำนวนไฟล์เกินกำหนด (สูงสุด 5 ไฟล์)'
            });
        }
    }
    
    if (error.message === 'ประเภทไฟล์ไม่ได้รับอนุญาต') {
        return res.status(400).json({
            success: false,
            message: 'ประเภทไฟล์ไม่ได้รับอนุญาต (รองรับ: jpg, png, gif, pdf, doc, docx, xls, xlsx, txt)'
        });
    }
    
    next(error);
});

module.exports = router;