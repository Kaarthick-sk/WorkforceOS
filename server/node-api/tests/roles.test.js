const test = require('node:test');
const assert = require('node:assert/strict');
const { ROLES, normalizeRole, isCanonicalRole } = require('../config/roles');

test('canonical roles are exposed', () => {
    assert.deepEqual(Object.values(ROLES).sort(), ['HR', 'PM', 'TeamLead']);
});

test('legacy and display role names normalize to canonical roles', () => {
    assert.equal(normalizeRole('PM'), ROLES.PM);
    assert.equal(normalizeRole(' pm '), ROLES.PM);
    assert.equal(normalizeRole('HR'), ROLES.HR);
    assert.equal(normalizeRole('hr'), ROLES.HR);
    assert.equal(normalizeRole('TeamLead'), ROLES.TEAM_LEAD);
    assert.equal(normalizeRole('team lead'), ROLES.TEAM_LEAD);
    assert.equal(normalizeRole('TL'), ROLES.TEAM_LEAD);
    assert.equal(normalizeRole('user'), ROLES.TEAM_LEAD);
});

test('unknown roles are rejected', () => {
    assert.equal(normalizeRole('admin'), null);
    assert.equal(normalizeRole(''), null);
    assert.equal(normalizeRole(undefined), null);
    assert.equal(normalizeRole(42), null);
});

test('isCanonicalRole only accepts stored canonical values', () => {
    assert.equal(isCanonicalRole(ROLES.PM), true);
    assert.equal(isCanonicalRole(ROLES.HR), true);
    assert.equal(isCanonicalRole(ROLES.TEAM_LEAD), true);
    assert.equal(isCanonicalRole('user'), false);
});
