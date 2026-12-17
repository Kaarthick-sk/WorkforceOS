const Project = require('../models/Project');
const { ROLES } = require('../config/roles');
const { isValidObjectId } = require('../utils/validation');

function normalizeName(value) {
    if (typeof value !== 'string') return '';
    return value.trim().toLowerCase().replace(/_/g, ' ');
}

function isTeamLeadOfProject(user, project) {
    if (!user || !project) return false;

    if (user.project && String(user.project) === String(project._id)) {
        return true;
    }

    const candidates = new Set([
        normalizeName(user.fullname),
        normalizeName(user.username)
    ]);
    candidates.delete('');

    return candidates.has(normalizeName(project.tl));
}

// Allows project managers to access any project. Team Leads may only access
// a project they are assigned to. The project is attached to req.project.
const authorizeProjectAccess = (source = 'params', key = 'id') => async (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Authentication required' });

    const rawId = source === 'body' ? req.body?.[key] : req.params?.[key];

    if (req.user.role === ROLES.PM) {
        if (rawId === undefined || rawId === null || rawId === '') return next();
        if (!isValidObjectId(rawId)) {
            return res.status(400).json({ message: 'Invalid project id' });
        }
        try {
            const project = await Project.findById(rawId);
            if (!project) return res.status(404).json({ message: 'Project not found' });
            req.project = project;
            return next();
        } catch {
            return res.status(404).json({ message: 'Project not found' });
        }
    }

    if (req.user.role !== ROLES.TEAM_LEAD) {
        return res.status(403).json({ message: 'Forbidden' });
    }

    // Portfolio-wide analysis is keyed to the authenticated TL. The controller
    // builds its project list from req.user; no project id is needed or trusted.
    const isWorkspaceRequest = source === 'body' &&
        req.body?.workspace === true &&
        (rawId === undefined || rawId === null || rawId === '');
    if (isWorkspaceRequest) return next();

    if (!rawId) {
        return res.status(400).json({ message: 'Project is required' });
    }
    if (!isValidObjectId(rawId)) {
        return res.status(400).json({ message: 'Invalid project id' });
    }

    try {
        const project = await Project.findById(rawId);
        if (!project) return res.status(404).json({ message: 'Project not found' });
        if (!isTeamLeadOfProject(req.user, project)) {
            return res.status(403).json({ message: 'Forbidden' });
        }
        req.project = project;
        return next();
    } catch {
        return res.status(404).json({ message: 'Project not found' });
    }
};

module.exports = {
    authorizeProjectAccess,
    isTeamLeadOfProject
};
