const crypto = require('crypto');
const User = require('../models/User');
const { ROLES } = require('../config/roles');
const { isNonEmptyString } = require('../utils/validation');

function generateTempPassword() {
    return `TL-${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(2).toString('hex')}`;
}

function userListProjection() {
    return 'username fullname role project createdAt updatedAt mustChangePassword';
}

// GET /api/users/team-leads
async function listTeamLeads(req, res) {
    try {
        const query = req.query.q;
        const filter = { role: ROLES.TEAM_LEAD };

        if (isNonEmptyString(query, 100)) {
            const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(escaped, 'i');
            filter.$or = [{ username: regex }, { fullname: regex }];
        }

        const users = await User.find(filter)
            .select(userListProjection())
            .sort({ createdAt: -1 });

        const data = users.map((u) => ({
            id: String(u._id),
            username: u.username,
            fullname: u.fullname || '',
            role: u.role,
            projectId: u.project ? String(u.project) : null,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt
        }));

        return res.json(data);
    } catch (err) {
        console.error('Failed to list team leads:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
}

// POST /api/users/team-leads/:id/reset-password
async function resetTeamLeadPassword(req, res) {
    if (!req.params.id || !/^[0-9a-fA-F]{24}$/.test(req.params.id)) {
        return res.status(400).json({ message: 'Invalid team lead id' });
    }

    try {
        const user = await User.findOne({ _id: req.params.id, role: ROLES.TEAM_LEAD }).select('+password');
        if (!user) return res.status(404).json({ message: 'Team lead not found' });

        const tempPassword = generateTempPassword();
        user.password = tempPassword;
        user.mustChangePassword = true;
        await user.save();

        return res.json({
            message: 'Temporary password generated. Share it securely; the team lead must change it on next login.',
            username: user.username,
            temporaryPassword: tempPassword
        });
    } catch (err) {
        console.error('Failed to reset team lead password:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
}

module.exports = {
    listTeamLeads,
    resetTeamLeadPassword
};
