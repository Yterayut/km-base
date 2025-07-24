// app.js - Fixed version with complete routes
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
require('dotenv').config();
const pool = require('./config/database');
const authRoutes = require('./routes/auth');
const kmRoutes = require('./routes/km');
const productsRoutes = require('./routes/products');
const articlesRoutes = require('./routes/articles');
const searchRoutes = require('./routes/search');
const usersRoutes = require('./routes/users');
const analyticsRoutes = require('./routes/analytics');
const migrationRoutes = require('./routes/migration');
const { router: notificationsRoutes } = require('./routes/notifications');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 9999;

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// CORS configuration
app.use(cors({
    origin: process.env.NODE_ENV === 'production' 
        ? ['http://192.168.20.10:8877', 'http://192.168.20.10:8888', 'http://localhost', 'http://192.168.20.10'] 
        : ['http://localhost:3000', 'http://localhost:5173', 'http://192.168.20.10:8877', 'http://192.168.20.10:8888'],
    credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Root route
app.get('/', (req, res) => {
    res.json({ 
        message: 'Oneclimate Knowledge Base API',
        status: 'OK',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        node_version: process.version,
        environment: process.env.NODE_ENV || 'development'
    });
});

// API base route
app.get('/api', (req, res) => {
    res.json({ 
        message: 'Oneclimate Knowledge Base API',
        status: 'OK',
        version: '1.0.0',
        endpoints: [
            'GET /api/health - Health check',
            'POST /api/auth/login - User login',
            'GET /api/auth/profile - Get user profile',
            'POST /api/auth/logout - User logout'
        ],
        timestamp: new Date().toISOString()
    });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    try {
        res.json({ 
            status: 'OK', 
            timestamp: new Date().toISOString(),
            environment: process.env.NODE_ENV || 'development',
            node_version: process.version,
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            dependencies: {
                express: require('express/package.json').version,
                multer: require('multer/package.json').version,
                pg: require('pg/package.json').version
            }
        });
    } catch (error) {
        console.error('Health check error:', error);
        res.status(500).json({
            status: 'ERROR',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});


// File upload configuration
const multer = require('multer');
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 // 10MB
    },
    fileFilter: (req, file, cb) => {
        // Allow common file types
        const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|txt|md/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (extname && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('Invalid file type'));
        }
    }
});


// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/km', kmRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/articles', articlesRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/migration', migrationRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({ 
        error: 'Route not found',
        path: req.originalUrl,
        method: req.method,
        available_routes: [
            'GET /',
            'GET /api',
            'GET /api/health',
            'POST /api/auth/login',
            'GET /api/articles',
            'POST /api/articles'
        ]
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Error occurred:', {
        message: err.message,
        stack: err.stack,
        url: req.url,
        method: req.method,
        timestamp: new Date().toISOString()
    });
    
    res.status(500).json({ 
        error: 'Something went wrong!',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
        timestamp: new Date().toISOString()
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Oneclimate Knowledge Base Backend running on port ${PORT}`);
    console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🔗 API Base URL: http://localhost:${PORT}/api`);
    console.log(`🌐 Access from network: http://192.168.20.10:${PORT}/api`);
    console.log(`📁 Upload directory: ${path.resolve('uploads')}`);
    console.log(`🎯 Node.js version: ${process.version}`);
});

module.exports = app;
