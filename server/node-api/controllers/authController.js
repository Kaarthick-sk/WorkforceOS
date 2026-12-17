const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { ROLES, normalizeRole } = require('../config/roles');
const { isNonEmptyString } = require('../utils/validation');

const INVALID_CREDENTIALS = { message: 'Invalid credentials' };

// Admin console roles are provisioned from environment passwords only. These
// identities do not need User records; the signed token carries the role.
const ADMIN_IDENTITIES = {
    [ROLES.PM]: { id: 'env-admin-pm', username: 'pm', fullname: 'Project Manager' },
    [ROLES.HR]: { id: 'env-admin-hr', username: 'hr', fullname: 'HR Manager' }
};

// POST /api/auth/login
const login = async (req, res) => {
    const { username, password } = req.body || {};

    if (!isNonEmptyString(username, 100) || !isNonEmptyString(password, 200)) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    try {
        const user = await User.findOne({ username: username.trim() })
            .select('+password +mustChangePassword')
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
                project: user.project,
                mustChangePassword: Boolean(user.mustChangePassword)
            }
        });
    } catch (err) {
        console.error('Login failed:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

function adminPasswordFor(role) {
    // Uppercase is canonical; lowercase aliases are accepted for convenience.
    const upper = process.env[`${role}_PASS`];
    const lower = process.env[`${role.toLowerCase()}_pass`];
    if (typeof upper === 'string' && upper) return upper;
    if (typeof lower === 'string' && lower) return lower;
    return '';
}

function passwordsMatch(entered, expected) {
    const enteredHash = crypto.createHash('sha256').update(String(entered)).digest();
    const expectedHash = crypto.createHash('sha256').update(String(expected)).digest();
    return crypto.timingSafeEqual(enteredHash, expectedHash);
}

// POST /api/auth/admin-login
// The admin console presents a PM/HR dropdown instead of a username field.
// Passwords come only from PM_PASS / HR_PASS (or pm_pass / hr_pass).
const adminLogin = async (req, res) => {
    const { role: requestedRole, password } = req.body || {};

    if (!isNonEmptyString(requestedRole, 20) || !isNonEmptyString(password, 200)) {
        return res.status(400).json({ message: 'Role and password are required' });
    }

    const role = normalizeRole(requestedRole);
    if (!ADMIN_IDENTITIES[role]) {
        return res.status(403).json({ message: 'Invalid admin role' });
    }

    const expected = adminPasswordFor(role);
    if (!expected || !passwordsMatch(password, expected)) {
        return res.status(401).json(INVALID_CREDENTIALS);
    }

    const identity = ADMIN_IDENTITIES[role];
    const token = jwt.sign(
        { id: identity.id, username: identity.username, fullname: identity.fullname, role, admin: true },
        process.env.JWT_SECRET,
        { expiresIn: '8h', algorithm: 'HS256' }
    );

    return res.json({
        token,
        user: {
            id: identity.id,
            username: identity.username,
            fullname: identity.fullname,
            role
        }
    });
};

// POST /api/auth/change-password
const changePassword = async (req, res) => {
    if (req.user?.admin) {
        return res.status(400).json({ message: 'Admin passwords are managed in the server environment' });
    }

    const { currentPassword, newPassword } = req.body || {};

    if (!isNonEmptyString(currentPassword, 200) || !isNonEmptyString(newPassword, 200)) {
        return res.status(400).json({ message: 'Current and new passwords are required' });
    }
    if (newPassword.length < 8) {
        return res.status(400).json({ message: 'New password must be at least 8 characters' });
    }

    try {
        const user = await User.findById(req.user.id).select('+password +mustChangePassword');
        if (!user) return res.status(401).json({ message: 'Authentication required' });

        const isMatch = await user.matchPassword(currentPassword);
        if (!isMatch) return res.status(400).json({ message: 'Current password is incorrect' });

        user.password = newPassword;
        user.mustChangePassword = false;
        await user.save();

        return res.json({ message: 'Password changed successfully' });
    } catch (err) {
        console.error('Password change failed:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

module.exports = { login, adminLogin, changePassword };
