const Project = require('../models/Project');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { ROLES, normalizeRole } = require('../config/roles');
const ragClient = require('../services/ragClient');
const { buildProjectTeamMembers } = require('../services/projectTeam');
const crypto = require('crypto');
const {
    isValidObjectId,
    isNonEmptyString,
    isOptionalString,
    isOneOf,
    escapeRegex,
    pick
} = require('../utils/validation');

function generateTempPassword() {
    return `TL-${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(2).toString('hex')}`;
}

const COMMITMENTS = ['full', 'partial', 'very_less'];
const PROJECT_STATUSES = ['Active', 'On Hold', 'Completed', 'Cancelled'];
const EDITABLE_PROJECT_FIELDS = [
    'project',
    'company',
    'prob_statement',
    'requirements',
    'period_alloted',
    'status'
];

function recalculateEngagement(emp) {
    const commitments = emp.active_projects.map(p => p.commitment);
    if (commitments.includes('full')) emp.engagement_level = 'strongly engaged';
    else if (commitments.includes('partial')) emp.engagement_level = 'moderate engagement';
    else if (commitments.includes('very_less')) emp.engagement_level = 'minimal engagement';
    else emp.engagement_level = 'Not Assigned';
}

async function findUniqueEmployeeByName(name) {
    const matches = await Employee.find({ name }).limit(2);
    if (matches.length === 0) return { error: 'missing' };
    if (matches.length > 1) return { error: 'ambiguous' };
    return { employee: matches[0] };
}

function parseMember(raw) {
    const source = typeof raw === 'string' ? { name: raw } : (raw || {});
    const name = source.name;
    if (!isNonEmptyString(name, 150)) return null;

    const priority = source.priority === undefined ? 0 : Number(source.priority);
    if (!Number.isFinite(priority) || priority < 0 || priority > 100) return null;

    const commitment = source.commitment || 'partial';
    if (!isOneOf(commitment, COMMITMENTS)) return null;

    return { name: name.trim(), priority, commitment, role: 'member' };
}

// GET /api/projects
const getProjects = async (req, res) => {
    try {
        const projects = await Project.find().sort({ createdAt: -1 });
        res.json(projects);
    } catch (err) {
        console.error('Failed to list projects:', err.message);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /api/projects/:id
const getProjectById = async (req, res) => {
    try {
        const project = req.project || await Project.findById(req.params.id);
        if (!project) return res.status(404).json({ message: 'Project not found' });

        const base = typeof project.toObject === 'function' ? project.toObject() : { ...project };
        try {
            base.teamMembers = await buildProjectTeamMembers(project);
        } catch (err) {
            console.error('Failed to load assigned employees for project:', err.message);
            base.teamMembers = [];
        }
        return res.json(base);
    } catch (err) {
        console.error('Failed to load project:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

// GET /api/projects/user/:userId
const getProjectByUser = async (req, res) => {
    if (req.user.role === ROLES.TEAM_LEAD && req.params.userId !== req.user.id) {
        return res.status(403).json({ message: 'Forbidden' });
    }
    if (!isValidObjectId(req.params.userId)) {
        return res.status(400).json({ message: 'Invalid user id' });
    }

    try {
        const user = await User.findById(req.params.userId);
        if (!user) return res.status(404).json({ message: 'User not found' });

        const or = [];
        if (user.project) or.push({ _id: user.project });
        if (user.fullname) or.push({ tl: user.fullname });

        const usernamePattern = user.username.replace(/_/g, ' ');
        or.push({ tl: { $regex: new RegExp('^' + escapeRegex(usernamePattern) + '$', 'i') } });

        const projects = await Project.find({ $or: or }).sort({ createdAt: -1 });
        return res.json(projects);
    } catch (err) {
        console.error('Failed to load user projects:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

// POST /api/projects/recommend
const recommendTeam = async (req, res) => {
    const { requirements, deadline } = req.body || {};
    if (!isOptionalString(requirements, 5000) || !isOptionalString(deadline, 200)) {
        return res.status(400).json({ message: 'Invalid recommendation input' });
    }

    try {
        const employees = await Employee.find();
        const employeeStatuses = employees.map(emp => {
            const isTL = emp.active_projects.some(ap => ap.role === 'TL');
            const fullCommitment = emp.active_projects.some(ap => ap.commitment === 'full');
            const partialCommitment = emp.active_projects.some(ap => ap.commitment === 'partial');
            const veryLessCommitment = emp.active_projects.some(ap => ap.commitment === 'very_less');

            let commitment = 'none';
            if (fullCommitment) commitment = 'full';
            else if (partialCommitment) commitment = 'partial';
            else if (veryLessCommitment) commitment = 'very_less';

            return { name: emp.name, is_tl: isTL, commitment };
        });

        const result = await ragClient.recommendMembers({
            requirements: requirements || '',
            deadline: deadline || '',
            employee_statuses: employeeStatuses
        });
        return res.json(result);
    } catch (err) {
        return ragClient.handleRagError(res, err);
    }
};

// POST /api/projects
const createProject = async (req, res) => {
    const {
        company, project, prob_statement, requirements, deadline, period_alloted,
        tl, members
    } = req.body || {};

    if (!isNonEmptyString(company, 200) || !isNonEmptyString(project, 200) || !isNonEmptyString(tl, 150)) {
        return res.status(400).json({ message: 'Client company, project name, and team lead are required' });
    }
    if (!isOptionalString(prob_statement, 5000) || !isOptionalString(requirements, 5000) ||
        !isOptionalString(deadline, 200) || !isOptionalString(period_alloted, 200)) {
        return res.status(400).json({ message: 'Invalid project details' });
    }

    const rawMembers = members === undefined ? [] : members;
    if (!Array.isArray(rawMembers) || rawMembers.length > 100) {
        return res.status(400).json({ message: 'Members must be an array of at most 100 entries' });
    }

    const parsedMembers = [];
    for (const raw of rawMembers) {
        const member = parseMember(raw);
        if (!member) return res.status(400).json({ message: 'Invalid team member entry' });
        parsedMembers.push(member);
    }

    const tlName = tl.trim();
    const username = tlName.toLowerCase().replace(/\s+/g, '_');
    if (!isNonEmptyString(username, 100)) {
        return res.status(400).json({ message: 'Team lead name is too long' });
    }

    try {
        const existingUser = await User.findOne({ username }).select('+password +mustChangePassword');
        const existingRole = existingUser ? normalizeRole(existingUser.role) : null;
        if (existingUser && existingRole !== ROLES.TEAM_LEAD) {
            return res.status(409).json({ message: 'That username belongs to a different account type' });
        }

        const tlResult = await findUniqueEmployeeByName(tlName);
        if (tlResult.error === 'missing') {
            return res.status(400).json({ message: 'Team lead must be an existing employee' });
        }
        if (tlResult.error === 'ambiguous') {
            return res.status(409).json({ message: 'Multiple employees share this name; names must be unique' });
        }
        const tlEmployee = tlResult.employee;

        if (tlEmployee.active_projects.some(p => p.role === 'TL')) {
            return res.status(400).json({ message: `${tlName} is already a TL in another active project.` });
        }

        // Deduplicate, remove the TL from the member list, and verify every
        // member exists before writing anything.
        const memberMap = new Map();
        for (const member of parsedMembers) {
            if (member.name === tlName) continue;
            if (!memberMap.has(member.name)) memberMap.set(member.name, member);
        }

        const employeeByName = new Map([[tlEmployee.name, tlEmployee]]);
        for (const name of memberMap.keys()) {
            const result = await findUniqueEmployeeByName(name);
            if (result.error === 'missing') {
                return res.status(400).json({ message: `Employee not found: ${name}` });
            }
            if (result.error === 'ambiguous') {
                return res.status(409).json({ message: 'Multiple employees share this name; names must be unique' });
            }
            employeeByName.set(name, result.employee);
        }

        const formattedMembers = [
            ...Array.from(memberMap.values()).map(m => ({ ...m, role: 'member' })),
            { name: tlName, priority: 100, commitment: 'full', role: 'TL' }
        ];

        const assigned_date = new Date().toISOString().split('T')[0];
        const newProject = new Project({
            project: project.trim(),
            company: company.trim(),
            tl: tlName,
            members: formattedMembers,
            assigned_date,
            period_alloted: period_alloted || deadline || '',
            prob_statement: prob_statement || '',
            requirements: requirements || '',
            status: 'Active'
        });
        await newProject.save();

        for (const member of formattedMembers) {
            const emp = employeeByName.get(member.name);
            if (!emp) continue;
            if (!emp.active_projects.some(p => String(p.project_id) === String(newProject._id))) {
                emp.active_projects.push({
                    project_id: newProject._id,
                    role: member.role,
                    commitment: member.commitment
                });
            }
            recalculateEngagement(emp);
            await emp.save();
        }

        let tempPassword = null;
        if (existingUser) {
            existingUser.project = newProject._id;
            existingUser.fullname = tlName;
            existingUser.role = ROLES.TEAM_LEAD;
            tempPassword = generateTempPassword();
            existingUser.password = tempPassword;
            existingUser.mustChangePassword = true;
            await existingUser.save();
        } else {
            tempPassword = generateTempPassword();
            const tlUser = new User({
                username,
                password: tempPassword,
                fullname: tlName,
                role: ROLES.TEAM_LEAD,
                project: newProject._id,
                mustChangePassword: true
            });
            await tlUser.save();
        }

        return res.status(201).json({
            message: 'Project created successfully',
            project: newProject,
            tlCredentials: {
                username,
                password: tempPassword,
                isTemporaryPassword: true
            }
        });
    } catch (err) {
        if (err && err.code === 11000) {
            return res.status(409).json({ message: 'An account or record with these details already exists' });
        }
        console.error('Error creating project:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

// PUT /api/projects/:id/allocation
const updateAllocation = async (req, res) => {
    const { members } = req.body || {};
    if (!Array.isArray(members) || members.length > 100) {
        return res.status(400).json({ message: 'Members must be an array of at most 100 entries' });
    }

    const project = req.project;
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const parsedMembers = [];
    for (const raw of members) {
        const member = parseMember(raw);
        if (!member) return res.status(400).json({ message: 'Invalid team member entry' });
        parsedMembers.push(member);
    }

    const byName = new Map();
    for (const member of parsedMembers) byName.set(member.name, member);

    // The TL always remains attached to their project.
    byName.set(project.tl, { name: project.tl, priority: 100, commitment: 'full', role: 'TL' });

    const normalizedMembers = Array.from(byName.values()).map(member =>
        member.name === project.tl
            ? { ...member, priority: 100, commitment: 'full', role: 'TL' }
            : { ...member, role: 'member' }
    );

    try {
        const employeeByName = new Map();
        for (const member of normalizedMembers) {
            const result = await findUniqueEmployeeByName(member.name);
            if (result.error === 'missing') {
                return res.status(400).json({ message: `Employee not found: ${member.name}` });
            }
            if (result.error === 'ambiguous') {
                return res.status(409).json({ message: 'Multiple employees share this name; names must be unique' });
            }
            employeeByName.set(member.name, result.employee);
        }

        project.members = normalizedMembers;
        await project.save();

        const memberNames = new Set(normalizedMembers.map(m => m.name));

        for (const member of normalizedMembers) {
            const emp = employeeByName.get(member.name);
            if (!emp) continue;
            const index = emp.active_projects.findIndex(p => String(p.project_id) === String(project._id));
            if (index > -1) {
                emp.active_projects[index].role = member.role;
                emp.active_projects[index].commitment = member.commitment;
            } else {
                emp.active_projects.push({
                    project_id: project._id,
                    role: member.role,
                    commitment: member.commitment
                });
            }
            recalculateEngagement(emp);
            await emp.save();
        }

        // Remove employees that were dropped from the project.
        const assigned = await Employee.find({ 'active_projects.project_id': project._id });
        for (const emp of assigned) {
            if (memberNames.has(emp.name)) continue;
            const before = emp.active_projects.length;
            emp.active_projects = emp.active_projects.filter(
                p => String(p.project_id) !== String(project._id)
            );
            if (emp.active_projects.length !== before) {
                recalculateEngagement(emp);
                await emp.save();
            }
        }

        return res.json({ message: 'Allocation updated successfully', project });
    } catch (err) {
        console.error('Failed to update allocation:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

// PUT /api/projects/:id
const updateProject = async (req, res) => {
    const body = req.body || {};
    const updates = pick(body, EDITABLE_PROJECT_FIELDS);

    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: 'No editable fields supplied' });
    }
    if (updates.project !== undefined && !isNonEmptyString(updates.project, 200)) {
        return res.status(400).json({ message: 'Invalid project name' });
    }
    if (updates.company !== undefined && !isNonEmptyString(updates.company, 200)) {
        return res.status(400).json({ message: 'Invalid company name' });
    }
    if (!isOptionalString(updates.prob_statement, 5000) ||
        !isOptionalString(updates.requirements, 5000) ||
        !isOptionalString(updates.period_alloted, 200)) {
        return res.status(400).json({ message: 'Invalid project details' });
    }
    if (updates.status !== undefined && !isOneOf(updates.status, PROJECT_STATUSES)) {
        return res.status(400).json({ message: 'Invalid project status' });
    }

    try {
        const project = await Project.findById(req.params.id);
        if (!project) return res.status(404).json({ message: 'Project not found' });

        const previousStatus = project.status;
        for (const [key, value] of Object.entries(updates)) {
            project[key] = value;
        }

        if (project.status === 'Completed' && previousStatus !== 'Completed') {
            project.completion_date = new Date().toISOString().split('T')[0];
            for (const member of project.members) {
                const emp = await Employee.findOne({ name: member.name });
                if (!emp) continue;
                const before = emp.active_projects.length;
                emp.active_projects = emp.active_projects.filter(
                    p => String(p.project_id) !== String(project._id)
                );
                if (emp.active_projects.length !== before) {
                    recalculateEngagement(emp);
                    await emp.save();
                }
            }
        }

        await project.save();
        return res.json(project);
    } catch (err) {
        console.error('Failed to update project:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /api/projects/:id
const deleteProject = async (req, res) => {
    if (!isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid project id' });
    }
    try {
        const project = await Project.findById(req.params.id);
        if (!project) return res.status(404).json({ message: 'Project not found' });

        for (const member of project.members) {
            const emp = await Employee.findOne({ name: member.name });
            if (!emp) continue;
            const before = emp.active_projects.length;
            emp.active_projects = emp.active_projects.filter(
                p => String(p.project_id) !== String(project._id)
            );
            if (emp.active_projects.length !== before) {
                recalculateEngagement(emp);
                await emp.save();
            }
        }

        await Project.findByIdAndDelete(project._id);
        return res.json({ message: 'Project deleted successfully' });
    } catch (err) {
        console.error('Failed to delete project:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    getProjects,
    getProjectById,
    getProjectByUser,
    createProject,
    updateProject,
    deleteProject,
    recommendTeam,
    updateAllocation
};
