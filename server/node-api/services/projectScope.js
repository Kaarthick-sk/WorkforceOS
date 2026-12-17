const Project = require('../models/Project');
const { escapeRegex } = require('../utils/validation');

// Build the same project query used by the Team Lead dashboard. The identity
// always comes from the authenticated user record, never from the request body.
function buildUserProjectQuery(user) {
    const or = [];
    if (user && user.project) or.push({ _id: user.project });

    const names = new Set();
    if (typeof user?.fullname === 'string' && user.fullname.trim()) {
        names.add(user.fullname.trim());
    }
    if (typeof user?.username === 'string' && user.username.trim()) {
        names.add(user.username.trim().replace(/_/g, ' '));
    }

    for (const name of names) {
        or.push({ tl: name });
        or.push({ tl: { $regex: new RegExp('^' + escapeRegex(name) + '$', 'i') } });
    }

    return or.length ? { $or: or } : { _id: { $in: [] } };
}

async function findProjectsForUser(user) {
    const projects = await Project.find(buildUserProjectQuery(user));
    return (projects || []).slice().sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return bTime - aTime;
    });
}

module.exports = {
    buildUserProjectQuery,
    findProjectsForUser
};
