const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

process.env.JWT_SECRET = 'test-only-secret';

const state = {
    validToken: false,
    payload: null,
    user: null
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'jsonwebtoken') {
        return {
            verify(token) {
                if (!state.validToken) throw new Error('invalid or expired');
                return state.payload;
            }
        };
    }
    if (request.endsWith('models/User')) {
        return {
            findById() {
                return { select: async () => state.user };
            }
        };
    }
    return originalLoad.apply(this, arguments);
};

const {
    verifyToken,
    authorizeRoles,
    authorizeSelfOrRoles
} = require('../middleware/authMiddleware');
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

function teamLead(overrides = {}) {
    return {
        _id: '507f1f77bcf86cd799439011',
        username: 'tl_one',
        fullname: 'TL One',
        role: 'TeamLead',
        project: null,
        ...overrides
    };
}

test('requests without a bearer token get 401', async () => {
    const { res, nextCalled } = await run(verifyToken, { headers: {} });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('non-bearer authorization headers get 401', async () => {
    const { res, nextCalled } = await run(verifyToken, { headers: { authorization: 'Basic abc' } });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('invalid and expired tokens both get 401', async () => {
    state.validToken = false;
    const { res, nextCalled } = await run(verifyToken, {
        headers: { authorization: 'Bearer expired-token' }
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('a valid token for a deleted user gets 401', async () => {
    state.validToken = true;
    state.payload = { id: '507f1f77bcf86cd799439011' };
    state.user = null;
    const { res, nextCalled } = await run(verifyToken, {
        headers: { authorization: 'Bearer valid-token' }
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('a valid token loads the current role from the database', async () => {
    state.validToken = true;
    state.payload = { id: '507f1f77bcf86cd799439011', role: 'PM' };
    state.user = teamLead({ role: 'user' });
    const req = { headers: { authorization: 'Bearer valid-token' } };
    const { res, nextCalled } = await run(verifyToken, req);
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
    // The token claimed PM, but the stored legacy role wins.
    assert.equal(req.user.role, ROLES.TEAM_LEAD);
});

test('an account with an unknown stored role gets 401', async () => {
    state.validToken = true;
    state.payload = { id: '507f1f77bcf86cd799439011' };
    state.user = teamLead({ role: 'ghost' });
    const { res, nextCalled } = await run(verifyToken, {
        headers: { authorization: 'Bearer valid-token' }
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('an environment admin token is trusted without a User record', async () => {
    state.validToken = true;
    state.user = null;
    state.payload = {
        id: 'env-admin-hr',
        username: 'hr',
        fullname: 'HR Manager',
        role: 'HR',
        admin: true
    };
    const req = { headers: { authorization: 'Bearer admin-token' } };
    const { res, nextCalled } = await run(verifyToken, req);

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
    assert.equal(req.user.role, ROLES.HR);
    assert.equal(req.user.admin, true);
    assert.equal(req.user.id, 'env-admin-hr');
});

test('an environment admin token cannot claim the Team Lead role', async () => {
    state.validToken = true;
    state.payload = { id: 'env-admin-fake', role: 'TeamLead', admin: true };
    const { res, nextCalled } = await run(verifyToken, {
        headers: { authorization: 'Bearer admin-token' }
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('authorizeRoles rejects an authenticated but unauthorized role with 403', async () => {
    const middleware = authorizeRoles(ROLES.PM);
    const { res, nextCalled } = await run(middleware, { user: { role: ROLES.TEAM_LEAD } });
    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
});

test('authorizeRoles allows a permitted role', async () => {
    const middleware = authorizeRoles(ROLES.PM, ROLES.HR);
    const { res, nextCalled } = await run(middleware, { user: { role: ROLES.HR } });
    assert.equal(res.statusCode, 200);
    assert.equal(nextCalled, true);
});

test('authorizeSelfOrRoles lets a Team Lead read only their own id', async () => {
    const middleware = authorizeSelfOrRoles('userId', [ROLES.PM]);
    const own = await run(middleware, {
        user: { id: '507f1f77bcf86cd799439011', role: ROLES.TEAM_LEAD },
        params: { userId: '507f1f77bcf86cd799439011' }
    });
    assert.equal(own.nextCalled, true);

    const other = await run(middleware, {
        user: { id: '507f1f77bcf86cd799439011', role: ROLES.TEAM_LEAD },
        params: { userId: '507f1f77bcf86cd799439012' }
    });
    assert.equal(other.res.statusCode, 403);
    assert.equal(other.nextCalled, false);
});

test('authorizeSelfOrRoles lets a PM read any user id', async () => {
    const middleware = authorizeSelfOrRoles('userId', [ROLES.PM]);
    const { nextCalled } = await run(middleware, {
        user: { id: '507f1f77bcf86cd799439011', role: ROLES.PM },
        params: { userId: '507f1f77bcf86cd799439012' }
    });
    assert.equal(nextCalled, true);
});

test.after(() => {
    Module._load = originalLoad;
});
