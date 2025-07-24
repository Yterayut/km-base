# Knowledge Management Base (KM-Base)

🌱 **A modern, eco-friendly knowledge management system built with Node.js and PostgreSQL**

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
   cp .env.template .env
   # Edit .env with your database credentials and configuration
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

Copy `backend/.env.template` to `backend/.env` and configure:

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

- **Authentication**: JWT-based authentication system
- **Authorization**: Role-based access control
- **Input Validation**: Comprehensive input sanitization
- **XSS Protection**: HTML sanitization for user content
- **Rate Limiting**: API endpoint protection
- **CORS**: Configurable cross-origin resource sharing
- **Security Headers**: Helmet.js for security headers
- **Password Security**: bcrypt with configurable salt rounds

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