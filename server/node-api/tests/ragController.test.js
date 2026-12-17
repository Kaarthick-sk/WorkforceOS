const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const PROJECT_ID = '507f1f77bcf86cd799439011';
const state = {
    payload: null,
    teamMembers: [],
    projects: []
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (/\/services\/ragClient$/.test(request)) {
        return {
            async analyzeProject(payload) {
                state.payload = payload;
                return { response: 'ok' };
            },
            async recommendMembers() { return {}; },
            async summarizeProject() { return {}; },
            async syncEmployeesToRag() { return { count: 0 }; },
            handleRagError(res) { return res.status(503).json({ message: 'AI service unavailable' }); }
        };
    }
    if (/\/services\/projectTeam$/.test(request)) {
        return {
            async buildProjectTeamMembers() { return state.teamMembers; }
        };
    }
    if (request.endsWith('models/Project')) {
        return {
            find(filter) {
                if (!filter) return state.projects;
                const matches = (condition, project) => {
                    if (condition._id) {
                        if (condition._id.$in) return condition._id.$in.includes(project._id);
                        return project._id === condition._id;
                    }
                    if (condition.$or) return condition.$or.some((item) => matches(item, project));
                    if (condition.tl) {
                        if (condition.tl.$regex) {
                            return new RegExp(condition.tl.$regex, condition.tl.$options || '').test(project.tl);
                        }
                        return project.tl === condition.tl;
                    }
                    return false;
                };
                return state.projects.filter((project) => matches(filter, project));
            }
        };
    }
    return originalLoad.apply(this, arguments);
};

const { analyzeProject } = require('../controllers/ragController');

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

function scopedProject() {
    return {
        _id: PROJECT_ID,
        project: 'Scoped Project',
        company: 'Real Client',
        prob_statement: 'Saved problem',
        requirements: 'Saved requirements',
        members: [{ name: 'Alice', role: 'TL', commitment: 'full', priority: 10 }],
        status: 'On Hold',
        period_alloted: '6 weeks',
        assigned_date: '2024-01-01',
        createdAt: new Date('2024-01-02T00:00:00.000Z')
    };
}

test('analyzeProject uses database context and never mixes other projects', async () => {
    state.payload = null;
    state.teamMembers = [{
        name: 'Alice',
        designation: 'Lead Developer',
        role: 'TL',
        commitment: 'full',
        priority: 10
    }];
    state.projects = [scopedProject(), { _id: 'other', project: 'Other Project' }];

    const res = mockResponse();
    await analyzeProject({
        user: { role: 'PM' },
        project: scopedProject(),
        body: {
            project_id: PROJECT_ID,
            question: 'Who is assigned?',
            project_name: 'Tampered Name',
            status: 'Active',
            members: [{ name: 'Mallory', email: 'private@example.com' }]
        }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(state.payload.project_name, 'Scoped Project');
    assert.equal(state.payload.company, 'Real Client');
    assert.equal(state.payload.status, 'On Hold');
    assert.equal(state.payload.deadline, '6 weeks');
    assert.equal(state.payload.assigned_date, '2024-01-01');
    assert.equal(state.payload.created_at, '2024-01-02T00:00:00.000Z');
    assert.deepEqual(state.payload.members, ['Alice']);
    assert.deepEqual(state.payload.member_details, state.teamMembers);
    assert.deepEqual(state.payload.projects.map((p) => p._id), [PROJECT_ID]);
    assert.equal(JSON.stringify(state.payload).includes('private@example.com'), false);
});

test('legacy body-only analysis keeps only allowlisted member fields', async () => {
    state.payload = null;
    state.teamMembers = [];
    state.projects = [{ _id: 'other', project: 'Other Project' }];

    const res = mockResponse();
    await analyzeProject({
        user: { role: 'PM' },
        body: {
            project_name: 'Body Project',
            question: 'Summarize',
            status: 'Active',
            period_alloted: '2 weeks',
            members: [{
                name: 'Bob',
                email: 'private@example.com',
                role: 'member',
                commitment: 'partial',
                priority: 4
            }]
        }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(state.payload.members, ['Bob']);
    assert.deepEqual(state.payload.member_details, [{
        name: 'Bob',
        role: 'member',
        commitment: 'partial',
        priority: 4
    }]);
    assert.equal(JSON.stringify(state.payload).includes('private@example.com'), false);
    assert.equal(state.payload.projects.length, 1);
});

test('workspace analysis derives projects from the authenticated Team Lead only', async () => {
    state.payload = null;
    state.teamMembers = [];
    const ownProject = {
        _id: PROJECT_ID,
        project: 'TL One Project',
        tl: 'TL One',
        company: 'Real Client',
        prob_statement: 'Saved problem',
        requirements: 'React',
        members: [{ name: 'Alice', role: 'TL', commitment: 'full', priority: 10, email: 'private@example.com' }],
        status: 'Active',
        period_alloted: '6 weeks',
        assigned_date: '2024-01-01',
        createdAt: new Date('2024-01-02T00:00:00.000Z')
    };
    state.projects = [
        ownProject,
        { _id: 'other', project: 'Other TL Project', tl: 'Other TL', status: 'Active' }
    ];

    const res = mockResponse();
    await analyzeProject({
        user: { id: 'user-1', role: 'TeamLead', fullname: 'TL One', username: 'tl_one' },
        body: {
            workspace: true,
            question: 'How many active projects do I have?',
            projects: [{ project: 'Tampered Project' }]
        }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(state.payload.workspace, true);
    assert.deepEqual(state.payload.projects.map((p) => p.project), ['TL One Project']);
    assert.equal(state.payload.projects[0].status, 'Active');
    assert.equal(JSON.stringify(state.payload).includes('Other TL Project'), false);
    assert.equal(JSON.stringify(state.payload).includes('Tampered Project'), false);
    assert.equal(JSON.stringify(state.payload).includes('private@example.com'), false);
    assert.equal(state.payload.project_id, undefined);
});

test.after(() => {
    Module._load = originalLoad;
});
