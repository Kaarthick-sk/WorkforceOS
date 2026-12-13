const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { normalizeRole } = require('../config/roles');
const { isNonEmptyString } = require('../utils/validation');

const INVALID_CREDENTIALS = { message: 'Invalid credentials' };

// POST /api/auth/login
const login = async (req, res) => {
    const { username, password } = req.body || {};

    if (!isNonEmptyString(username, 100) || !isNonEmptyString(password, 200)) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    try {
        const user = await User.findOne({ username: username.trim() })
            .select('+password')
            .populate('project');

        if (!user) return res.status(401).json(INVALID_CREDENTIALS);

        const isMatch = await user.matchPassword(password);
        if (!isMatch) return res.status(401).json(INVALID_CREDENTIALS);

        // Roles are never accepted from the request body. The stored role is
        // the only source of truth. Legacy 'user' accounts are mapped to TeamLead.
        const role = normalizeRole(user.role);
        if (!role) {
            return res.status(403).json({ message: 'Account is not authorized' });
        }

        if (user.role !== role) {
            user.role = role;
            await user.save();
        }

        const token = jwt.sign(
            { id: String(user._id), username: user.username, role },
            process.env.JWT_SECRET,
            { expiresIn: '8h', algorithm: 'HS256' }
        );

        return res.json({
            token,
            user: {
                id: String(user._id),
                username: user.username,
                fullname: user.fullname,
                role,
                project: user.project
            }
        });
    } catch (err) {
        console.error('Login failed:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

module.exports = { login };
