const Project = require('../models/Project');
const ragClient = require('../services/ragClient');
const { buildProjectTeamMembers } = require('../services/projectTeam');
const { findProjectsForUser } = require('../services/projectScope');
const { ROLES } = require('../config/roles');
const { isOptionalString } = require('../utils/validation');

function memberNames(project) {
    return (project.members || []).map(m => (typeof m === 'string' ? m : m.name)).filter(Boolean);
}

function bodyMemberNames(members) {
    if (!Array.isArray(members) || members.length > 100) return [];
    return members
        .map(m => (typeof m === 'string' ? m : m && m.name))
        .filter(name => typeof name === 'string' && name.trim())
        .map(name => name.trim());
}

function bodyMemberDetails(members) {
    if (!Array.isArray(members) || members.length > 100) return [];
    return members
        .map((m) => {
            const raw = typeof m === 'string' ? { name: m } : (m || {});
            if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
            return {
                name: raw.name.trim(),
                role: typeof raw.role === 'string' ? raw.role : '',
                commitment: typeof raw.commitment === 'string' ? raw.commitment : '',
                priority: raw.priority === undefined ? null : raw.priority
            };
        })
        .filter(Boolean);
}

function formatStoredDate(value) {
    if (!value) return '';
    if (value instanceof Date) return value.toISOString();
    return typeof value === 'string' ? value : '';
}

function workspaceProjectPayload(project) {
    return {
        id: project._id ? String(project._id) : '',
        project: project.project || '',
        company: project.company || '',
        prob_statement: project.prob_statement || '',
        requirements: project.requirements || '',
        members: bodyMemberDetails(project.members),
        member_details: bodyMemberDetails(project.members),
        status: project.status || '',
        deadline: project.period_alloted || '',
        assigned_date: project.assigned_date || '',
        completion_date: project.completion_date || '',
        created_at: formatStoredDate(project.createdAt)
    };
}

function validateBodyProjectFields(body) {
    return isOptionalString(body.project_name, 200) &&
        isOptionalString(body.company, 200) &&
        isOptionalString(body.prob_statement, 5000) &&
        isOptionalString(body.requirements, 5000) &&
        isOptionalString(body.status, 50);
}

// Scope chart/analysis data to the Team Lead's own projects. PMs retain the
// existing all-project view.
async function getScopedProjects(req) {
    // When a specific project is in scope, never let chart data pull in other projects.
    if (req.project) {
        return [req.project];
    }
    if (req.user.role === ROLES.PM) {
        return Project.find();
    }
    if (req.user.role === ROLES.TEAM_LEAD) {
        return findProjectsForUser(req.user);
    }
    return [];
}

// POST /api/rag/recommend-members
const recommendMembers = async (req, res) => {
    const { requirements, deadline } = req.body || {};
    if (!isOptionalString(requirements, 5000) || !isOptionalDateString(deadline, { allowPast: false })) {
        return res.status(400).json({ message: 'Invalid recommendation input' });
    }
    try {
        const result = await ragClient.recommendMembers({
            requirements: requirements || '',
            deadline: deadline || ''
        });
        return res.json(result);
    } catch (err) {
        return ragClient.handleRagError(res, err);
    }
};

// POST /api/rag/analyze-project
const analyzeProject = async (req, res) => {
    const body = req.body || {};
    const question = body.question === undefined ? 'What is the overview of this project?' : body.question;

    if (!isOptionalString(question, 2000)) {
        return res.status(400).json({ message: 'Invalid question' });
    }
    if (!validateBodyProjectFields(body)) {
        return res.status(400).json({ message: 'Invalid project details' });
    }

    try {
        // A TL workspace request has no project_id. The project list is derived
        // from the authenticated user only; body-supplied projects are ignored.
        if (body.workspace === true && !req.project && req.user?.role === ROLES.TEAM_LEAD) {
            const projects = await findProjectsForUser(req.user);
            const result = await ragClient.analyzeProject({
                workspace: true,
                question,
                projects: projects.map(workspaceProjectPayload)
            });
            return res.json(result);
        }

        const project = req.project;
        // For Team Leads, project content is always taken from the database,
        // never from the request body. PMs may use the legacy body-only path.
        const source = project || body;
        const memberDetails = project
            ? await buildProjectTeamMembers(project)
            : bodyMemberDetails(body.members);
        const payload = {
            project_name: source.project_name || source.project || '',
            company: source.company || '',
            prob_statement: source.prob_statement || '',
            requirements: source.requirements || '',
            members: project ? memberNames(project) : bodyMemberNames(body.members),
            member_details: memberDetails,
            status: source.status || '',
            deadline: source.period_alloted || '',
            assigned_date: source.assigned_date || '',
            created_at: formatStoredDate(source.createdAt),
            question: question || 'What is the overview of this project?'
        };

        const projects = await getScopedProjects(req);
        payload.projects = projects;
        const result = await ragClient.analyzeProject(payload);
        return res.json(result);
    } catch (err) {
        return ragClient.handleRagError(res, err);
    }
};

// POST /api/rag/project-summary
const projectSummary = async (req, res) => {
    const body = req.body || {};
    if (!validateBodyProjectFields(body)) {
        return res.status(400).json({ message: 'Invalid project details' });
    }

    try {
        const project = req.project;
        const source = project || body;
        const result = await ragClient.summarizeProject({
            project_name: source.project_name || source.project || '',
            company: source.company || '',
            prob_statement: source.prob_statement || '',
            requirements: source.requirements || '',
            members: project ? memberNames(project) : bodyMemberNames(body.members),
            status: source.status || 'Active'
        });
        return res.json(result);
    } catch (err) {
        return ragClient.handleRagError(res, err);
    }
};

// POST /api/rag/sync-employees
const syncEmployees = async (req, res) => {
    try {
        const result = await ragClient.syncEmployeesToRag();
        return res.json({ message: 'Employees synchronized', count: result.count });
    } catch (err) {
        return ragClient.handleRagError(res, err);
    }
};

module.exports = { recommendMembers, analyzeProject, projectSummary, syncEmployees };
