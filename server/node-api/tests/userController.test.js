const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const TL_ID = '507f1f77bcf86cd799439011';
const DUPLICATE_TL_ID = '507f1f77bcf86cd799439012';
const P1 = '507f1f77bcf86cd799439021';
const P2 = '507f1f77bcf86cd799439022';
const P3 = '507f1f77bcf86cd799439023';

const state = {
    users: [],
    employees: [],
    projects: [],
    resetUser: null
};

function chain(result) {
    const query = Promise.resolve(result);
    query.select = () => query;
    query.sort = () => query;
    return query;
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request.endsWith('models/User')) {
        return {
            find: () => chain(state.users),
            findOne: () => chain(state.resetUser)
        };
    }
    if (request.endsWith('models/Employee')) {
        return { find: () => chain(state.employees) };
    }
    if (request.endsWith('models/Project')) {
        return { find: () => chain(state.projects) };
    }
    return originalLoad.apply(this, arguments);
};

const { listTeamLeads, resetTeamLeadPassword } = require('../controllers/userController');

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

function teamLead(overrides = {}) {
    return {
        _id: TL_ID,
        username: 'tl_one',
        fullname: 'TL One',
        role: 'TeamLead',
        project: P1,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        ...overrides
    };
}

test('team lead listing is deduplicated and keeps every project association', async () => {
    state.users = [
        teamLead(),
        teamLead({ project: P2 }),
        teamLead({ _id: DUPLICATE_TL_ID, project: P2, createdAt: new Date('2024-02-01T00:00:00.000Z') })
    ];
    state.employees = [{
        name: 'TL One',
        active_projects: [
            { project_id: P1, role: 'TL' },
            { project_id: P3, role: 'TL' }
        ]
    }];
    state.projects = [
        { _id: P1, project: 'Project One', status: 'Active', tl: 'TL One' },
        { _id: P2, project: 'Project Two', status: 'On Hold', tl: 'TL One' },
        { _id: P3, project: 'Project Three', status: 'Active', tl: 'TL One' },
        { _id: '507f1f77bcf86cd799439024', project: 'Other TL Project', status: 'Active', tl: 'Other TL' }
    ];

    const res = mockResponse();
    await listTeamLeads({ query: {} }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].id, TL_ID);
    assert.equal(res.body[0].username, 'tl_one');
    assert.equal(res.body[0].projectCount, 3);
    assert.deepEqual(
        res.body[0].projects.map((p) => p.id).sort(),
        [P1, P2, P3].sort()
    );
});

test('password reset still works for the canonical team lead id', async () => {
    let saved = false;
    state.resetUser = {
        username: 'tl_one',
        password: 'old',
        save: async function save() {
            saved = true;
        }
    };
    state.users = [state.resetUser];

    const res = mockResponse();
    await resetTeamLeadPassword({ params: { id: TL_ID } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.username, 'tl_one');
    assert.match(res.body.temporaryPassword, /^TL-/);
    assert.equal(saved, true);
});

test.after(() => {
    Module._load = originalLoad;
});
