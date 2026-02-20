// Set test environment variables before any imports
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.CERT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';
process.env.REDIS_HOST = 'localhost';
process.env.REDIS_PORT = '6379';
process.env.REDIS_PASSWORD = '';
process.env.PREFEITURA_URL = 'http://localhost:4000';
process.env.CORS_ORIGIN = 'http://localhost:3000';
