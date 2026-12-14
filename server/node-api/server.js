// Configuration for this service lives in server/node-api/.env.
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dns = require('dns');

const authRoutes = require('./routes/authRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const projectRoutes = require('./routes/projectRoutes');
const ragRoutes = require('./routes/ragRoutes');
const userRoutes = require('./routes/userRoutes');
const { syncEmployeesToRag } = require('./services/ragClient');

const REQUIRED_ENV = ['MONGO_URI', 'JWT_SECRET', 'RAG_API', 'RAG_SHARED_SECRET'];

function getAllowedOrigins() {
    const raw = process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001';
    return raw.split(',').map(value => value.trim()).filter(Boolean);
}

function createApp() {
    const app = express();

    if (dns.setDefaultResultOrder) {
        dns.setDefaultResultOrder('ipv4first');
    }

    app.disable('x-powered-by');

    app.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'no-referrer');
        next();
    });

    app.use(cors({
        origin: getAllowedOrigins(),
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization']
    }));
    app.use(express.json({ limit: '100kb' }));

    app.use('/api/auth', authRoutes);
    app.use('/api/employees', employeeRoutes);
    app.use('/api/projects', projectRoutes);
    app.use('/api/rag', ragRoutes);
    app.use('/api/users', userRoutes);

    app.get('/health', (req, res) => res.json({ status: 'Node API running' }));

    app.use((req, res) => res.status(404).json({ message: 'Not found' }));

    app.use((err, req, res, next) => {
        if (err && err.type === 'entity.parse.failed') {
            return res.status(400).json({ message: 'Invalid JSON body' });
        }
        console.error('Unhandled API error:', err && err.message ? err.message : 'unknown');
        return res.status(500).json({ message: 'Internal server error' });
    });

    return app;
}

async function startServer() {
    const missing = REQUIRED_ENV.filter(name => !process.env[name]);
    if (missing.length > 0) {
        console.error(`Missing required environment variables: ${missing.join(', ')}`);
        process.exitCode = 1;
        return null;
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');

    const app = createApp();
    const port = process.env.PORT || 5001;
    const server = app.listen(port, () => {
        console.log(`Server running on http://localhost:${port}`);
    });

    const runSync = async (retries = 10) => {
        try {
            const result = await syncEmployeesToRag();
            console.log(`Synced ${result.count} employees to the RAG service`);
        } catch (err) {
            if (retries > 0) {
                console.log(`RAG sync failed; retrying in 5s (${retries} attempts left)`);
                setTimeout(() => runSync(retries - 1), 5000);
            } else {
                console.warn('RAG sync failed after retries');
            }
        }
    };

    setTimeout(() => runSync(), 3000);
    return server;
}

if (require.main === module) {
    startServer().catch(err => {
        console.error('Server startup failed:', err.message);
        process.exitCode = 1;
    });
}

module.exports = { createApp, startServer };
