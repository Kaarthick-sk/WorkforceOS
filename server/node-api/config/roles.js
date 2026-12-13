const ROLES = Object.freeze({
    PM: 'PM',
    HR: 'HR',
    TEAM_LEAD: 'TeamLead'
});

const ROLE_ALIASES = Object.freeze({
    pm: ROLES.PM,
    hr: ROLES.HR,
    teamlead: ROLES.TEAM_LEAD,
    'team lead': ROLES.TEAM_LEAD,
    tl: ROLES.TEAM_LEAD,
    user: ROLES.TEAM_LEAD
});

function normalizeRole(value) {
    if (typeof value !== 'string') return null;
    return ROLE_ALIASES[value.trim().toLowerCase()] || null;
}

function isCanonicalRole(value) {
    return Object.values(ROLES).includes(value);
}

module.exports = { ROLES, normalizeRole, isCanonicalRole };
