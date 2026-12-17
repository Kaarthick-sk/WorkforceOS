const Employee = require('../models/Employee');

// Build a restricted view of the employees assigned to a project. Only names,
// designations, and this project's assignment details are returned; emails,
// skills, and other employee records are never exposed.
async function buildProjectTeamMembers(project) {
    const members = project.members || [];
    const names = members
        .map((m) => (typeof m === 'string' ? m : m && m.name))
        .filter((name) => typeof name === 'string' && name.trim());

    if (names.length === 0) return [];

    const employees = await Employee.find({
        $or: [
            { 'active_projects.project_id': project._id },
            { name: { $in: names } }
        ]
    });

    const byName = new Map();
    for (const emp of employees) {
        const name = typeof emp.name === 'string' ? emp.name : '';
        if (!name || byName.has(name)) continue;
        const assignment = (emp.active_projects || []).find(
            (p) => String(p.project_id) === String(project._id)
        );
        byName.set(name, {
            designation: typeof emp.role === 'string' ? emp.role.trim() : '',
            assignmentRole: assignment ? assignment.role : '',
            assignmentCommitment: assignment ? assignment.commitment : ''
        });
    }

    return names.map((name) => {
        const projectMember = members.find(
            (m) => (typeof m === 'string' ? m : m && m.name) === name
        ) || {};
        const employee = byName.get(name) || {};
        return {
            name,
            designation: employee.designation || '',
            role: projectMember.role || employee.assignmentRole || 'member',
            commitment: projectMember.commitment || employee.assignmentCommitment || '',
            priority: projectMember.priority === undefined ? null : projectMember.priority
        };
    });
}

module.exports = { buildProjectTeamMembers };
