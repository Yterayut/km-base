# 🌱 KM-Base - Secure Knowledge Management System

[![Security Status](https://img.shields.io/badge/security-hardened-green.svg)](https://github.com/security)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node.js-18%2B-brightgreen.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/postgresql-12%2B-blue.svg)](https://postgresql.org/)

A modern, secure knowledge management platform built with Node.js, PostgreSQL, and vanilla JavaScript. Features article management, knowledge base creation, user authentication, and real-time collaboration.

## 📋 Overview

KM-Base is a comprehensive knowledge management platform designed for organizations to create, manage, and share knowledge articles and resources. It features a modern, responsive web interface with role-based access control and a robust backend API.

## ✨ Features

- 📚 **Article Management**: Create, read, update, and delete knowledge articles
- 🔍 **Advanced Search**: Full-text search capabilities across all content
- 👥 **User Management**: Role-based access control (Admin, Editor, User)
- 💬 **Comment System**: Real-time commenting on articles with authorization
- 🔐 **Security**: JWT authentication, input sanitization, and XSS protection
- 📱 **Responsive Design**: Modern, mobile-friendly eco-themed interface
- 🔔 **Notifications**: Real-time notification system
- 📊 **Analytics**: Article view tracking and basic analytics
- 🏷️ **Categorization**: Product-based categorization system

## 🛠️ Technology Stack

### Backend
- **Node.js** with Express.js framework
- **PostgreSQL** database with connection pooling
- **JWT** for authentication
- **bcrypt** for password hashing
- **Helmet** for security headers
- **Rate limiting** for API protection
- **Multer** for file uploads

### Frontend
- **HTML5** with modern CSS3
- **Vanilla JavaScript** (ES6+)
- **Font Awesome** icons
- **Responsive CSS Grid** and Flexbox
- **Progressive Web App** ready

## 🚀 Quick Start

### Prerequisites
- Node.js (v18.0.0 or higher)
- PostgreSQL (v12 or higher)
- npm (v8.0.0 or higher)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/Yterayut/km-base.git
   cd km-base
   ```

2. **Setup Backend**
   ```bash
   cd backend
   npm install
   ```

3. **Configure Environment**
   ```bash
   cp .env.example .env
   # Edit .env with your database credentials and configuration
   # IMPORTANT: Never commit the .env file to version control
   ```

4. **Setup Database**
   ```bash
   # Create PostgreSQL database
   createdb km_database
   
   # Run database initialization (you'll need to create this)
   psql -d km_database -f database/init.sql
   ```

5. **Start the Application**
   ```bash
   # Start backend (from backend directory)
   npm start
   
   # Serve frontend (you can use any web server)
   # Example with Python:
   python -m http.server 8877
   
   # Or with Node.js serve:
   npx serve -l 8877
   ```

6. **Access the Application**
   - Frontend: http://localhost:8877
   - Backend API: http://localhost:9999/api

## 📁 Project Structure

```
km-base/
├── backend/                    # Backend Node.js application
│   ├── src/
│   │   ├── app.js             # Main application file
│   │   ├── config/            # Configuration files
│   │   │   └── database.js    # Database configuration
│   │   ├── controllers/       # Route controllers
│   │   ├── middleware/        # Custom middleware
│   │   ├── routes/           # API routes
│   │   └── utils/            # Utility functions
│   ├── uploads/              # File upload directory
│   ├── package.json          # Backend dependencies
│   └── .env.template         # Environment configuration template
├── frontend/                 # Frontend application files
├── src/                     # Additional source files
├── index.html              # Main frontend file
├── package.json           # Project metadata
├── .gitignore            # Git ignore rules
└── README.md            # This file
```

## 🔧 Configuration

### Environment Variables

Copy `.env.example` to `.env` and configure:

**🔒 Security Note**: Never commit real `.env` files. Only `.env.example` should be version controlled.

```env
# Server Configuration
NODE_ENV=development
PORT=9999

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=km_database
DB_USER=your_db_user
DB_PASSWORD=your_secure_password

# JWT Configuration
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRE=24h

# Security
CORS_ORIGINS=http://localhost:8877,http://localhost:3000
BCRYPT_SALT_ROUNDS=12
```

## 🔐 Security Features

### Built-in Security
- **🛡️ Input Sanitization**: All user input is sanitized using `sanitize-html`
- **🔐 JWT Authentication**: Secure token-based authentication with configurable expiration
- **🔒 Password Security**: bcrypt with 12 salt rounds for password hashing
- **🚫 SQL Injection**: Parameterized queries throughout the application
- **🌐 CORS Protection**: Configurable cross-origin resource sharing policies
- **⚠️ Rate Limiting**: Prevent abuse with rate limiting middleware
- **🔗 XSS Protection**: HTML sanitization for user-generated content
- **📋 Role-based Access**: Admin, editor, and user roles with appropriate permissions

### Security Tools & Scanning
- **🔍 Gitleaks**: Automated secret detection and scanning
- **🪝 Pre-commit Hooks**: Prevent sensitive data from being committed
- **🛡️ Security Baseline**: Comprehensive `.secrets.baseline` for secret management
- **📝 ESLint Security**: Code linting with security-focused rules
- **🔄 Regular Audits**: Automated dependency vulnerability scanning

### Security Configuration Files
- `.gitleaks.toml` - Secret scanning configuration
- `.pre-commit-config.yaml` - Pre-commit security hooks
- `.secrets.baseline` - Security baseline for secret detection
- `.env.example` - Secure environment template (no real secrets)

### Security Commands
```bash
# Run comprehensive security scan
gitleaks detect --config .gitleaks.toml

# Install security hooks
pre-commit install

# Run security audit
npm audit

# Check for outdated dependencies
npm outdated
```

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/auth/login` - User login
- `GET /api/auth/profile` - Get user profile
- `POST /api/auth/logout` - User logout

### Article Endpoints
- `GET /api/articles` - List all articles
- `POST /api/articles` - Create new article (authenticated)
- `GET /api/articles/:id` - Get single article
- `DELETE /api/articles/:id` - Delete article (author/admin only)

### Comment Endpoints
- `GET /api/articles/:id/comments` - Get article comments
- `POST /api/articles/:id/comments` - Add comment (authenticated)
- `DELETE /api/articles/:articleId/comments/:commentId` - Delete comment (author/admin)

### Other Endpoints
- `GET /api/health` - Health check
- `GET /api/search` - Search articles
- `GET /api/notifications` - Get user notifications

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🌟 Features in Development

- [ ] Advanced analytics dashboard
- [ ] File attachment system
- [ ] Advanced search filters
- [ ] Email notifications
- [ ] API documentation with Swagger
- [ ] Docker containerization
- [ ] Automated testing suite

## 🐛 Known Issues

- Some legacy configuration files may contain development URLs
- Frontend uses dynamic API URL detection (may need adjustment for production)

## 📞 Support

For support and questions:
- Create an issue on GitHub
- Check the documentation in the `/docs` folder (if available)

## 🙏 Acknowledgments

- Built with modern web technologies
- Inspired by eco-friendly design principles
- Designed for scalability and maintainability

---

**Note**: This is a knowledge management system designed for internal use. Please ensure you configure proper security settings before deploying to production.