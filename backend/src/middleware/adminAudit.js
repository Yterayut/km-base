// middleware/adminAudit.js - Admin Audit Logging Middleware
const pool = require('../config/database');

/**
 * Admin audit logging middleware
 * Logs all admin actions with detailed information
 */
const adminAuditLogger = (action, targetType = null) => {
    return async (req, res, next) => {
        // Store original res.json to intercept response
        const originalJson = res.json;
        const startTime = Date.now();

        // Override res.json to capture response data
        res.json = function(data) {
            const endTime = Date.now();
            const duration = endTime - startTime;

            // Log the admin action after response is sent
            logAdminAction(req, action, targetType, data, duration)
                .catch(error => {
                    console.error('Admin audit logging error:', error);
                });

            // Call original res.json
            return originalJson.call(this, data);
        };

        next();
    };
};

/**
 * Log admin action to database
 */
async function logAdminAction(req, action, targetType, responseData, duration) {
    try {
        const details = {
            method: req.method,
            path: req.path,
            query: req.query,
            body: sanitizeBody(req.body),
            success: responseData?.success || false,
            duration: duration,
            timestamp: new Date().toISOString()
        };

        // Extract target ID from request parameters or body
        const targetId = req.params.id || req.body.id || req.body.targetId || null;

        // Get user agent and IP address
        const userAgent = req.get('User-Agent') || null;
        const ipAddress = req.ip || req.connection.remoteAddress || null;

        await pool.query(
            'INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, details, ip_address, user_agent) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [
                req.user?.id || null,
                action,
                targetType,
                targetId,
                details,
                ipAddress,
                userAgent
            ]
        );

        // Log high-priority actions to console as well
        if (isHighPriorityAction(action)) {
            console.log(`🔒 ADMIN ACTION: ${action}`, {
                adminId: req.user?.id,
                adminName: req.user?.full_name,
                targetType,
                targetId,
                ipAddress,
                timestamp: new Date().toISOString()
            });
        }

    } catch (error) {
        console.error('Failed to log admin action:', error);
    }
}

/**
 * Sanitize request body to remove sensitive information
 */
function sanitizeBody(body) {
    if (!body) return null;

    const sanitized = { ...body };
    
    // Remove sensitive fields
    const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth'];
    sensitiveFields.forEach(field => {
        if (sanitized[field]) {
            sanitized[field] = '[REDACTED]';
        }
    });

    return sanitized;
}

/**
 * Check if action is high priority and should be logged to console
 */
function isHighPriorityAction(action) {
    const highPriorityActions = [
        'user_delete',
        'user_role_update',
        'user_status_update',
        'system_config_update',
        'database_operation',
        'security_violation',
        'failed_login'
    ];

    return highPriorityActions.includes(action);
}

/**
 * Security monitoring middleware
 * Detects and logs suspicious admin activities
 */
const adminSecurityMonitor = async (req, res, next) => {
    try {
        // Check for suspicious patterns
        const suspiciousActivity = await detectSuspiciousActivity(req);
        
        if (suspiciousActivity.length > 0) {
            // Log security alert
            await logSecurityAlert(req, suspiciousActivity);
            
            // For critical security issues, block the request
            if (suspiciousActivity.some(alert => alert.severity === 'critical')) {
                return res.status(403).json({
                    success: false,
                    message: 'Security violation detected. Access denied.',
                    alertId: suspiciousActivity[0].id
                });
            }
        }

        next();
    } catch (error) {
        console.error('Admin security monitoring error:', error);
        next();
    }
};

/**
 * Detect suspicious admin activities
 */
async function detectSuspiciousActivity(req) {
    const alerts = [];
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userId = req.user?.id;

    // Check for rapid successive requests (potential brute force)
    const recentRequests = await pool.query(
        'SELECT COUNT(*) as count FROM admin_audit_logs WHERE admin_id = $1 AND ip_address = $2 AND created_at >= NOW() - INTERVAL \'1 minute\'',
        [userId, ipAddress]
    );

    if (parseInt(recentRequests.rows[0].count) > 20) {
        alerts.push({
            type: 'rapid_requests',
            severity: 'warning',
            message: 'Rapid successive admin requests detected',
            details: { count: recentRequests.rows[0].count }
        });
    }

    // Check for unusual IP address
    const userIpHistory = await pool.query(
        'SELECT DISTINCT ip_address FROM admin_audit_logs WHERE admin_id = $1 AND created_at >= NOW() - INTERVAL \'30 days\'',
        [userId]
    );

    const knownIPs = userIpHistory.rows.map(row => row.ip_address);
    if (knownIPs.length > 0 && !knownIPs.includes(ipAddress)) {
        alerts.push({
            type: 'new_ip_address',
            severity: 'info',
            message: 'Admin access from new IP address',
            details: { ipAddress, knownIPs }
        });
    }

    // Check for failed login attempts
    const failedLogins = await pool.query(
        'SELECT COUNT(*) as count FROM admin_audit_logs WHERE action = \'failed_login\' AND ip_address = $1 AND created_at >= NOW() - INTERVAL \'15 minutes\'',
        [ipAddress]
    );

    if (parseInt(failedLogins.rows[0].count) > 5) {
        alerts.push({
            type: 'multiple_failed_logins',
            severity: 'critical',
            message: 'Multiple failed login attempts detected',
            details: { count: failedLogins.rows[0].count }
        });
    }

    return alerts;
}

/**
 * Log security alert
 */
async function logSecurityAlert(req, alerts) {
    try {
        for (const alert of alerts) {
            await pool.query(
                'INSERT INTO admin_audit_logs (admin_id, action, details, ip_address, user_agent) VALUES ($1, $2, $3, $4, $5)',
                [
                    req.user?.id || null,
                    'security_alert',
                    {
                        alertType: alert.type,
                        severity: alert.severity,
                        message: alert.message,
                        details: alert.details,
                        timestamp: new Date().toISOString()
                    },
                    req.ip || req.connection.remoteAddress,
                    req.get('User-Agent')
                ]
            );
        }

        // Log critical alerts to console
        const criticalAlerts = alerts.filter(alert => alert.severity === 'critical');
        if (criticalAlerts.length > 0) {
            console.warn('🚨 SECURITY ALERT:', {
                adminId: req.user?.id,
                ipAddress: req.ip,
                alerts: criticalAlerts,
                timestamp: new Date().toISOString()
            });
        }

    } catch (error) {
        console.error('Failed to log security alert:', error);
    }
}

/**
 * Admin session validator
 * Validates admin session and logs session-related activities
 */
const adminSessionValidator = async (req, res, next) => {
    try {
        if (!req.user || req.user.role !== 'admin') {
            return next();
        }

        // Check if session is still valid
        const sessionCheck = await pool.query(
            'SELECT * FROM login_sessions WHERE user_id = $1 AND is_active = true AND expires_at > NOW()',
            [req.user.id]
        );

        if (sessionCheck.rows.length === 0) {
            // Log session expiry
            await pool.query(
                'INSERT INTO admin_audit_logs (admin_id, action, details, ip_address) VALUES ($1, $2, $3, $4)',
                [
                    req.user.id,
                    'session_expired',
                    { message: 'Admin session expired', timestamp: new Date().toISOString() },
                    req.ip
                ]
            );

            return res.status(401).json({
                success: false,
                message: 'Admin session expired. Please log in again.'
            });
        }

        // Update session activity
        await pool.query(
            'UPDATE login_sessions SET updated_at = NOW() WHERE user_id = $1 AND is_active = true',
            [req.user.id]
        );

        next();
    } catch (error) {
        console.error('Admin session validation error:', error);
        next();
    }
};

/**
 * Rate limiting with admin audit logging
 */
const adminRateLimitLogger = async (req, res, next) => {
    // Check if rate limit was exceeded
    const rateLimitInfo = {
        limit: req.rateLimit?.limit,
        current: req.rateLimit?.current,
        remaining: req.rateLimit?.remaining,
        resetTime: req.rateLimit?.resetTime
    };

    // Log rate limit status for monitoring
    if (rateLimitInfo.remaining <= 5) {
        await pool.query(
            'INSERT INTO admin_audit_logs (admin_id, action, details, ip_address) VALUES ($1, $2, $3, $4)',
            [
                req.user?.id || null,
                'rate_limit_warning',
                {
                    message: 'Admin approaching rate limit',
                    rateLimitInfo,
                    timestamp: new Date().toISOString()
                },
                req.ip
            ]
        ).catch(error => console.error('Rate limit logging error:', error));
    }

    next();
};

/**
 * Admin action validator
 * Validates admin permissions for specific actions
 */
const adminActionValidator = (requiredPermission) => {
    return async (req, res, next) => {
        try {
            // Check if user has required permission
            const hasPermission = await checkAdminPermission(req.user.id, requiredPermission);
            
            if (!hasPermission) {
                // Log permission violation
                await pool.query(
                    'INSERT INTO admin_audit_logs (admin_id, action, details, ip_address) VALUES ($1, $2, $3, $4)',
                    [
                        req.user.id,
                        'permission_violation',
                        {
                            requiredPermission,
                            attemptedAction: req.path,
                            message: 'Admin attempted action without required permission',
                            timestamp: new Date().toISOString()
                        },
                        req.ip
                    ]
                );

                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions for this action'
                });
            }

            next();
        } catch (error) {
            console.error('Admin action validation error:', error);
            next();
        }
    };
};

/**
 * Check admin permission (simplified version)
 */
async function checkAdminPermission(adminId, permission) {
    try {
        // For now, all admin users have all permissions
        // In a more complex system, you would have a permissions table
        const result = await pool.query(
            'SELECT role FROM users WHERE id = $1 AND role = \'admin\'',
            [adminId]
        );

        return result.rows.length > 0;
    } catch (error) {
        console.error('Permission check error:', error);
        return false;
    }
}

module.exports = {
    adminAuditLogger,
    adminSecurityMonitor,
    adminSessionValidator,
    adminRateLimitLogger,
    adminActionValidator,
    logAdminAction
};