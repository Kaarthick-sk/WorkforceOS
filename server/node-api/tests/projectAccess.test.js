const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const OWN_PROJECT_ID = '507f1f77bcf86cd799439011';
const OTHER_PROJECT_ID = '507f1f77bcf86cd799439012';

const state = { project: null };

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request.endsWith('models/Project')) {
        return { findById: async () => state.project };
    }
    return originalLoad.apply(this, arguments);
};

const { authorizeProjectAccess, isTeamLeadOfProject } = require('../middleware/projectAccess');
const { ROLES } = require('../config/roles');

function mockResponse() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

async function run(middleware, req) {
    const res = mockResponse();
    let nextCalled = false;
    await middleware(req, res, () => { nextCalled = true; });
    return { res, nextCalled };
}

function project(overrides = {}) {
    return {
        _id: OWN_PROJECT_ID,
        tl: 'TL One',
        members: [],
        ...overrides
    };
}

test('Team Lead identity matches by linked project id, fullname, or username', () => {
    const tl = { username: 'tl_one', fullname: 'TL One', project: OWN_PROJECT_ID };
    assert.equal(isTeamLeadOfProject(tl, project()), true);
    assert.equal(isTeamLeadOfProject({ ...tl, project: null }, project({ tl: 'tl one' })), true);
    assert.equal(isTeamLeadOfProject({ ...tl, fullname: '', project: null }, project({ tl: 'TL_One' })), true);
    assert.equal(isTeamLeadOfProject({ ...tl, project: null }, project({ tl: 'Other TL' })), false);
});

test('a Team Lead can access their own project', async () => {
    state.project = project();
    const req = {
        user: { id: '507f1f77bcf86cd799439013', username: 'tl_one', fullname: 'TL One', role: ROLES.TEAM_LEAD },
        params: { id: OWN_PROJECT_ID }
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('params', 'id'), req);
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
    assert.equal(req.project, state.project);
});

test('a Team Lead is denied another team lead project with 403', async () => {
    state.project = project({ tl: 'Other TL' });
    const req = {
        user: { id: '507f1f77bcf86cd799439013', username: 'tl_one', fullname: 'TL One', role: ROLES.TEAM_LEAD },
        params: { id: OTHER_PROJECT_ID }
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('params', 'id'), req);
    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
    assert.equal(req.project, undefined);
});

test('a PM can access any project', async () => {
    state.project = project({ tl: 'Other TL' });
    const req = {
        user: { id: '507f1f77bcf86cd799439014', role: ROLES.PM },
        params: { id: OTHER_PROJECT_ID }
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('params', 'id'), req);
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
    assert.equal(req.project, state.project);
});

test('a Team Lead needs a valid project id', async () => {
    const req = {
        user: { id: '507f1f77bcf86cd799439013', role: ROLES.TEAM_LEAD },
        params: { id: 'not-an-id' }
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('params', 'id'), req);
    assert.equal(res.statusCode, 400);
    assert.equal(nextCalled, false);
});

test('a Team Lead cannot omit the project id in the request body', async () => {
    const req = {
        user: { id: '507f1f77bcf86cd799439013', role: ROLES.TEAM_LEAD },
        body: {}
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('body', 'project_id'), req);
    assert.equal(res.statusCode, 400);
    assert.equal(nextCalled, false);
});

test('a Team Lead can use the workspace flag without a project id', async () => {
    const req = {
        user: { id: '507f1f77bcf86cd799439013', role: ROLES.TEAM_LEAD },
        body: { workspace: true, question: 'How many active projects do I have?' }
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('body', 'project_id'), req);
    assert.equal(res.statusCode, 200);
    assert.equal(nextCalled, true);
    assert.equal(req.project, undefined);
});

test('the workspace flag does not bypass project id authorization', async () => {
    state.project = project({ tl: 'Other TL' });
    const req = {
        user: { id: '507f1f77bcf86cd799439013', role: ROLES.TEAM_LEAD },
        body: { workspace: true, project_id: OTHER_PROJECT_ID }
    };
    const { res, nextCalled } = await run(authorizeProjectAccess('body', 'project_id'), req);
    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
});

test.after(() => {
    Module._load = originalLoad;
});
