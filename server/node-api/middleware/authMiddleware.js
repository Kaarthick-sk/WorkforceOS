const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ROLES, normalizeRole } = require('../config/roles');

const UNAUTHORIZED = { message: 'Authentication required' };
const ADMIN_ROLES = [ROLES.PM, ROLES.HR];

const verifyToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json(UNAUTHORIZED);
    }

    const token = authHeader.slice(7).trim();
    if (!token) return res.status(401).json(UNAUTHORIZED);

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        // Invalid and expired tokens are intentionally handled the same way.
        return res.status(401).json(UNAUTHORIZED);
    }

    try {
        if (!decoded || typeof decoded.id !== 'string' || !decoded.id) {
            return res.status(401).json(UNAUTHORIZED);
        }

        // Environment-provisioned admin roles are self-contained in the signed
        // token; they intentionally have no User document to look up.
        if (decoded.admin === true) {
            const adminRole = normalizeRole(decoded.role);
            if (!ADMIN_ROLES.includes(adminRole)) {
                return res.status(401).json(UNAUTHORIZED);
            }
            req.user = {
                id: decoded.id,
                username: decoded.username || adminRole.toLowerCase(),
                fullname: decoded.fullname || (adminRole === ROLES.HR ? 'HR Manager' : 'Project Manager'),
                role: adminRole,
                project: null,
                admin: true
            };
            return next();
        }

        const user = await User.findById(decoded.id).select('username fullname role project');
        if (!user) return res.status(401).json(UNAUTHORIZED);

        const role = normalizeRole(user.role);
        if (!role) return res.status(401).json(UNAUTHORIZED);

        req.user = {
            id: String(user._id),
            username: user.username,
            fullname: user.fullname,
            role,
            project: user.project
        };
        return next();
    } catch {
        return res.status(401).json(UNAUTHORIZED);
    }
};

const authorizeRoles = (...roles) => (req, res, next) => {
    if (!req.user) return res.status(401).json(UNAUTHORIZED);
    if (!roles.includes(req.user.role)) {
        return res.status(403).json({ message: 'Forbidden' });
    }
    return next();
};

const authorizeSelfOrRoles = (paramName, roles) => (req, res, next) => {
    if (!req.user) return res.status(401).json(UNAUTHORIZED);
    if (roles.includes(req.user.role)) return next();
    if (req.params[paramName] === req.user.id) return next();
    return res.status(403).json({ message: 'Forbidden' });
};

module.exports = verifyToken;
module.exports.verifyToken = verifyToken;
module.exports.authorizeRoles = authorizeRoles;
module.exports.authorizeSelfOrRoles = authorizeSelfOrRoles;
