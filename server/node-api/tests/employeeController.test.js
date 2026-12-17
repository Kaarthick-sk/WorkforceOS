const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const state = { employees: [] };

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request.endsWith('models/Employee')) {
        return { find: () => ({ sort: async () => state.employees }) };
    }
    if (/\/services\/ragClient$/.test(request)) {
        return { syncEmployeesToRag: async () => ({ count: 0 }) };
    }
    return originalLoad.apply(this, arguments);
};

const { getEmployees } = require('../controllers/employeeController');

function mockResponse() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test('eligible_tl still lists an employee already assigned as a Team Lead', async () => {
    state.employees = [{
        name: 'Ishitha Verma',
        active_projects: [{ project_id: '507f1f77bcf86cd799439088', role: 'TL' }]
    }];

    const res = mockResponse();
    await getEmployees({ query: { eligible_tl: 'true' } }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.map((emp) => emp.name), ['Ishitha Verma']);
});

test.after(() => {
    Module._load = originalLoad;
});
