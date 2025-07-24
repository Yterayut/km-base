const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Local authentication
router.post('/login', authController.login);
router.post('/register', authController.register);
router.post('/logout', authController.logout);

// Google SSO routes
router.get('/google', authController.googleAuth);
router.get('/google/callback', authController.googleCallback);

// Token validation and profile
router.get('/verify', authController.verifyToken);
router.get('/profile', authController.verifyToken);
router.post('/refresh', authController.refreshToken);

module.exports = router;
