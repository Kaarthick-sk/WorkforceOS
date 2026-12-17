const crypto = require('crypto');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Project = require('../models/Project');
const { ROLES } = require('../config/roles');
const { isNonEmptyString, escapeRegex } = require('../utils/validation');

function generateTempPassword() {
    return `TL-${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(2).toString('hex')}`;
}

function userListProjection() {
    return 'username fullname role project createdAt updatedAt mustChangePassword';
}

function nameKey(value) {
    return typeof value === 'string'
        ? value.trim().toLowerCase().replace(/_/g, ' ')
        : '';
}

function teamLeadNames(user) {
    const names = new Set();
    const fullname = typeof user?.fullname === 'string' ? user.fullname.trim() : '';
    const username = typeof user?.username === 'string' ? user.username.trim().replace(/_/g, ' ') : '';
    if (fullname) names.add(fullname);
    if (username) names.add(username);
    return Array.from(names);
}

// Collapse repeated rows for the same TL while keeping every project link.
// The canonical id is the one used by the password reset action.
function dedupeTeamLeads(users) {
    const byId = new Map();

    for (const user of users) {
        const id = String(user._id);
        const projectIds = user.project ? new Set([String(user.project)]) : new Set();
        const existing = byId.get(id);

        if (existing) {
            for (const projectId of projectIds) existing.projectIds.add(projectId);
            continue;
        }
        byId.set(id, { user, projectIds });
    }

    const byUsername = new Map();
    for (const entry of byId.values()) {
        const key = nameKey(entry.user.username);
        const existing = byUsername.get(key);

        if (!existing) {
            byUsername.set(key, entry);
            continue;
        }

        const existingTime = new Date(existing.user.createdAt || 0).getTime();
        const entryTime = new Date(entry.user.createdAt || 0).getTime();
        if (entryTime < existingTime) existing.user = entry.user;
        for (const projectId of entry.projectIds) existing.projectIds.add(projectId);
    }

    return Array.from(byUsername.values());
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

        const leads = dedupeTeamLeads(users);
        const names = Array.from(new Set(leads.flatMap((lead) => teamLeadNames(lead.user))));

        const employees = names.length
            ? await Employee.find({ name: { $in: names } }).select('name active_projects')
            : [];
        const employeeByKey = new Map();
        for (const employee of employees) {
            employeeByKey.set(nameKey(employee.name), employee);
        }

        const projectQuery = [];
        for (const lead of leads) {
            if (lead.projectIds.size) {
                projectQuery.push({ _id: { $in: Array.from(lead.projectIds) } });
            }
            for (const name of teamLeadNames(lead.user)) {
                projectQuery.push({ tl: name });
                projectQuery.push({ tl: { $regex: new RegExp('^' + escapeRegex(name) + '$', 'i') } });
            }
        }

        const projects = projectQuery.length
            ? await Project.find({ $or: projectQuery }).select('_id project status tl')
            : [];
        const projectByKey = new Map();
        for (const project of projects) {
            projectByKey.set(String(project._id), project);
        }

        const data = leads.map((lead) => {
            const assigned = new Map();
            for (const id of lead.projectIds) assigned.set(id, { role: '' });

            for (const name of teamLeadNames(lead.user)) {
                const employee = employeeByKey.get(nameKey(name));
                for (const link of employee?.active_projects || []) {
                    if (!link.project_id) continue;
                    const id = String(link.project_id);
                    assigned.set(id, { role: link.role || '' });
                }
            }

            for (const project of projects) {
                if (!teamLeadNames(lead.user).some((name) => nameKey(name) === nameKey(project.tl))) continue;
                const id = String(project._id);
                const current = assigned.get(id) || { role: '' };
                assigned.set(id, { ...current });
            }

            const projectList = Array.from(assigned.entries()).map(([id, info]) => {
                const project = projectByKey.get(id);
                return {
                    id,
                    name: project?.project || '',
                    status: project?.status || '',
                    role: info.role
                };
            });

            return {
                id: String(lead.user._id),
                username: lead.user.username,
                fullname: lead.user.fullname || '',
                role: lead.user.role,
                projectId: lead.user.project ? String(lead.user.project) : null,
                projects: projectList,
                projectCount: projectList.length,
                createdAt: lead.user.createdAt,
                updatedAt: lead.user.updatedAt
            };
        });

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
        const target = await User.findOne({ _id: req.params.id, role: ROLES.TEAM_LEAD }).select('+password');
        if (!target) return res.status(404).json({ message: 'Team lead not found' });

        // If legacy duplicate user rows exist for the same username, one reset
        // action updates all of them so the single listed account has one password.
        const accounts = await User.find({ role: ROLES.TEAM_LEAD, username: target.username })
            .select('+password');
        const targets = accounts.length ? accounts : [target];
        const tempPassword = generateTempPassword();
        for (const user of targets) {
            user.password = tempPassword;
            user.mustChangePassword = true;
            await user.save();
        }

        return res.json({
            message: 'Temporary password generated. Share it securely; the team lead must change it on next login.',
            username: target.username,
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
