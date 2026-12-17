const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const PROJECT_ID = '507f1f77bcf86cd799439011';

const state = {
    project: null,
    employee: null,
    employees: []
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request.endsWith('models/Project')) {
        return { findById: async () => state.project };
    }
    if (request.endsWith('models/Employee')) {
        return {
            findOne: async () => state.employee,
            find: async () => state.employees,
            findById: async () => null
        };
    }
    if (request.endsWith('models/User')) {
        return {
            findOne: async () => null,
            findById: async () => null,
            create: async () => null
        };
    }
    if (/\/services\/ragClient$/.test(request)) {
        return {
            recommendMembers: async () => ({ recommended_members: [] }),
            analyzeProject: async () => ({}),
            summarizeProject: async () => ({}),
            syncEmployeesToRag: async () => ({ count: 0 }),
            handleRagError: (res) => res.status(503).json({ message: 'AI service unavailable' })
        };
    }
    return originalLoad.apply(this, arguments);
};

const { getProjectById, updateProject } = require('../controllers/projectController');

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

function makeProject() {
    return {
        _id: PROJECT_ID,
        project: 'Original',
        company: 'Acme',
        prob_statement: 'old',
        requirements: 'old',
        period_alloted: '4 weeks',
        assigned_date: '2024-01-01',
        completion_date: '',
        tl: 'TL One',
        members: [{ name: 'TL One', role: 'TL' }],
        status: 'Active',
        save: async function save() { this.saved = true; }
    };
}

test('updateProject ignores fields outside the editable whitelist', async () => {
    state.project = makeProject();
    const body = {
        project: 'Updated',
        prob_statement: 'new statement',
        tl: 'Attacker',
        members: [{ name: 'Attacker', role: 'TL' }],
        assigned_date: '2000-01-01',
        completion_date: '2000-01-01',
        _id: '507f1f77bcf86cd799439012',
        status: 'Active'
    };

    const res = mockResponse();
    await updateProject({ params: { id: PROJECT_ID }, body }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(state.project.project, 'Updated');
    assert.equal(state.project.prob_statement, 'new statement');
    // These must never be accepted from a project update request.
    assert.equal(state.project.tl, 'TL One');
    assert.deepEqual(state.project.members, [{ name: 'TL One', role: 'TL' }]);
    assert.equal(state.project.assigned_date, '2024-01-01');
    assert.equal(state.project.completion_date, '');
    assert.equal(state.project._id, PROJECT_ID);
});

test('updateProject rejects a request with no editable fields', async () => {
    state.project = makeProject();
    const res = mockResponse();
    await updateProject({
        params: { id: PROJECT_ID },
        body: { tl: 'Attacker', members: [] }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(state.project.tl, 'TL One');
});

test('updateProject rejects an unknown status', async () => {
    state.project = makeProject();
    const res = mockResponse();
    await updateProject({
        params: { id: PROJECT_ID },
        body: { status: 'Hacked' }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(state.project.status, 'Active');
});

test('updateProject rejects an empty project name', async () => {
    state.project = makeProject();
    const res = mockResponse();
    await updateProject({
        params: { id: PROJECT_ID },
        body: { project: '   ' }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(state.project.project, 'Original');
});

test('getProjectById returns only restricted details for assigned employees', async () => {
    state.project = makeProject();
    state.employees = [{
        name: 'TL One',
        role: 'Lead Developer',
        email: 'private@example.com',
        skills: 'React, Node.js',
        active_projects: [{
            project_id: PROJECT_ID,
            role: 'TL',
            commitment: 'full'
        }]
    }];

    const res = mockResponse();
    await getProjectById({ params: { id: PROJECT_ID }, project: makeProject() }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.project, 'Original');
    assert.deepEqual(res.body.teamMembers, [{
        name: 'TL One',
        designation: 'Lead Developer',
        role: 'TL',
        commitment: 'full',
        priority: null
    }]);
    assert.equal(JSON.stringify(res.body.teamMembers).includes('private@example.com'), false);
    assert.equal(JSON.stringify(res.body.teamMembers).includes('React, Node.js'), false);
});

test.after(() => {
    Module._load = originalLoad;
});
