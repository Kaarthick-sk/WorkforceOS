const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

process.env.JWT_SECRET = 'test-only-secret';

const state = {
    user: null,
    signed: []
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'jsonwebtoken') {
        return {
            sign(payload, secret, options) {
                state.signed.push({ payload, secret, options });
                return 'signed-token';
            }
        };
    }
    if (request.endsWith('models/User')) {
        return {
            findOne() {
                return { select: () => ({ populate: async () => state.user }) };
            }
        };
    }
    return originalLoad.apply(this, arguments);
};

const { login, adminLogin } = require('../controllers/authController');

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

function makeUser(overrides = {}) {
    return {
        _id: '507f1f77bcf86cd799439011',
        username: 'tl_one',
        fullname: 'TL One',
        role: 'TeamLead',
        project: null,
        saved: false,
        async matchPassword(password) {
            return password === 'correct-password';
        },
        async save() {
            this.saved = true;
        },
        ...overrides
    };
}

test.beforeEach(() => {
    state.user = null;
    state.signed = [];
    // Windows process.env keys are case-insensitive; do not delete lowercase
    // aliases here or it would also remove the uppercase values.
    process.env.PM_PASS = 'pm-env-password';
    process.env.HR_PASS = 'hr-env-password';
});

test('the old hardcoded admin/admin login no longer works', async () => {
    const res = mockResponse();
    await login({ body: { username: 'admin', password: 'admin', role: 'PM' } }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(state.signed.length, 0);
});

test('role supplied by the client is ignored', async () => {
    state.user = makeUser({ role: 'TeamLead' });
    const res = mockResponse();
    await login({
        body: { username: 'tl_one', password: 'correct-password', role: 'PM' }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.role, 'TeamLead');
    assert.equal(state.signed.length, 1);
    assert.equal(state.signed[0].payload.role, 'TeamLead');
    assert.equal(state.signed[0].options.expiresIn, '8h');
    assert.equal(state.signed[0].options.algorithm, 'HS256');
});

test('legacy user accounts are persisted as TeamLead', async () => {
    state.user = makeUser({ role: 'user' });
    const res = mockResponse();
    await login({ body: { username: 'tl_one', password: 'correct-password' } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(state.user.role, 'TeamLead');
    assert.equal(state.user.saved, true);
    assert.equal(res.body.user.role, 'TeamLead');
});

test('unknown accounts and wrong passwords get the same 401', async () => {
    const missing = mockResponse();
    await login({ body: { username: 'nobody', password: 'whatever' } }, missing);
    assert.equal(missing.statusCode, 401);

    state.user = makeUser();
    const wrong = mockResponse();
    await login({ body: { username: 'tl_one', password: 'wrong' } }, wrong);
    assert.equal(wrong.statusCode, 401);
    assert.equal(state.signed.length, 0);
});

test('missing credentials are rejected with 400', async () => {
    const res = mockResponse();
    await login({ body: { username: '', password: '' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(state.signed.length, 0);
});

test('admin login uses the PM password from the environment', async () => {
    const res = mockResponse();
    await adminLogin({ body: { role: 'PM', password: 'pm-env-password' } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.role, 'PM');
    assert.equal(res.body.user.username, 'pm');
    assert.equal(state.signed.length, 1);
    assert.equal(state.signed[0].payload.role, 'PM');
    assert.equal(state.signed[0].payload.admin, true);
});

test('admin login uses the HR password from the environment', async () => {
    const res = mockResponse();
    await adminLogin({ body: { role: 'hr', password: 'hr-env-password' } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.role, 'HR');
    assert.equal(state.signed[0].payload.role, 'HR');
    assert.equal(state.signed[0].payload.admin, true);
});

test('admin login rejects a wrong password and a non-admin role', async () => {
    const wrong = mockResponse();
    await adminLogin({ body: { role: 'HR', password: 'nope' } }, wrong);
    assert.equal(wrong.statusCode, 401);
    assert.equal(state.signed.length, 0);

    const lead = mockResponse();
    await adminLogin({ body: { role: 'TeamLead', password: 'hr-env-password' } }, lead);
    assert.equal(lead.statusCode, 403);
    assert.equal(state.signed.length, 0);
});

test('admin login rejects missing credentials and unset passwords', async () => {
    const missing = mockResponse();
    await adminLogin({ body: { role: 'PM', password: '' } }, missing);
    assert.equal(missing.statusCode, 400);

    delete process.env.PM_PASS;
    const unset = mockResponse();
    await adminLogin({ body: { role: 'PM', password: 'pm-env-password' } }, unset);
    assert.equal(unset.statusCode, 401);
    assert.equal(state.signed.length, 0);
});

test.after(() => {
    Module._load = originalLoad;
});
