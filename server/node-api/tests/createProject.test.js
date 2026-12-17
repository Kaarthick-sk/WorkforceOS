const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const state = {
    employees: [],
    user: null,
    savedProjects: [],
    savedUser: false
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
    if (request.endsWith('models/User')) {
        return { findOne: () => ({ select: async () => state.user }) };
    }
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
        async save() { state.savedUser = true; }
    };

    const res = mockResponse();
    await createProject({
        body: {
            company: 'Globex',
            project: 'Second project',
            requirements: 'React',
            tl: 'Ishitha Verma',
            members: []
        }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(state.savedProjects.length, 1);
    assert.equal(state.employees[0].active_projects.length, 2);
    assert.equal(state.employees[0].active_projects[1].role, 'TL');
    assert.equal(state.savedUser, true);
});

test.after(() => {
    Module._load = originalLoad;
});
