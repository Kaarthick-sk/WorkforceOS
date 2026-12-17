const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const state = {
    employees: [],
    user: null,
    savedProjects: [],
    savedUser: false,
    createdUsers: []
};

class FakeProject {
    constructor(data) {
        Object.assign(this, data);
        this._id = '507f1f77bcf86cd799439099';
    }
    async save() {
        state.savedProjects.push(this);
    }
}

class FakeUser {
    constructor(data) {
        Object.assign(this, data);
    }
    async save() {
        state.createdUsers.push(this);
    }
}
FakeUser.findOne = () => ({ select: async () => state.user });

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request.endsWith('models/Project')) return FakeProject;
    if (request.endsWith('models/Employee')) {
        return {
            find: (filter) => ({
                limit: async () => state.employees.filter((emp) => !filter?.name || emp.name === filter.name)
            })
        };
    }
    if (request.endsWith('models/User')) return FakeUser;
    if (/\/services\/ragClient$/.test(request)) {
        return { syncEmployeesToRag: async () => ({ count: 0 }) };
    }
    return originalLoad.apply(this, arguments);
};

const { createProject } = require('../controllers/projectController');

function mockResponse() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

function makeBody(tl, project) {
    return {
        company: 'Globex',
        project,
        requirements: 'React',
        tl,
        members: []
    };
}

test('a Team Lead can be assigned to a second active project', async () => {
    state.savedProjects = [];
    state.savedUser = false;
    state.employees = [{
        name: 'Ishitha Verma',
        active_projects: [{ project_id: '507f1f77bcf86cd799439088', role: 'TL', commitment: 'full' }],
        async save() {}
    }];
    state.user = {
        username: 'ishitha_verma',
        fullname: 'Ishitha Verma',
        role: 'TeamLead',
        password: 'already-changed-password',
        mustChangePassword: false,
        async save() { state.savedUser = true; }
    };

    const res = mockResponse();
    await createProject({ body: makeBody('Ishitha Verma', 'Second project') }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(state.savedProjects.length, 1);
    assert.equal(state.employees[0].active_projects.length, 2);
    assert.equal(state.employees[0].active_projects[1].role, 'TL');
    assert.equal(state.savedUser, true);
});

test('a second project never regenerates the Team Lead password', async () => {
    state.user = {
        username: 'ishitha_verma',
        fullname: 'Ishitha Verma',
        role: 'TeamLead',
        password: 'already-changed-password',
        mustChangePassword: false,
        async save() {}
    };

    const res = mockResponse();
    await createProject({ body: makeBody('Ishitha Verma', 'Third project') }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(state.user.password, 'already-changed-password');
    assert.equal(state.user.mustChangePassword, false);
    assert.equal(res.body.tlCredentials.password, null);
    assert.equal(res.body.tlCredentials.isTemporaryPassword, false);
});

test('a brand new Team Lead still gets a temporary password', async () => {
    state.user = null;
    state.createdUsers = [];
    state.employees = [{
        name: 'New Lead',
        active_projects: [],
        async save() {}
    }];

    const res = mockResponse();
    await createProject({ body: makeBody('New Lead', 'Fresh project') }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(state.createdUsers.length, 1);
    assert.match(state.createdUsers[0].password, /^TL-/);
    assert.equal(state.createdUsers[0].mustChangePassword, true);
    assert.equal(res.body.tlCredentials.isTemporaryPassword, true);
    assert.equal(res.body.tlCredentials.password, state.createdUsers[0].password);
});

test.after(() => {
    Module._load = originalLoad;
});
