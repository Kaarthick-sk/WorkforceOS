const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function tag(name) {
    const fn = () => {};
    fn.tag = name;
    return fn;
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'express') {
        return {
            Router() {
                const routes = [];
                const router = { routes };
                for (const method of ['get', 'post', 'put', 'delete']) {
                    router[method] = (path, ...handlers) => {
                        routes.push({ method, path, handlers });
                    };
                }
                return router;
            }
        };
    }

    if (/\/middleware\/authMiddleware$/.test(request)) {
        // authRoutes imports the middleware as a default export, while other
        // routes import named exports. Support both shapes.
        const verifyToken = tag('verifyToken');
        verifyToken.verifyToken = verifyToken;
        verifyToken.authorizeRoles = (...roles) => tag(`roles:${roles.join('+')}`);
        verifyToken.authorizeSelfOrRoles = (param, roles) => tag(`self:${param}:${roles.join('+')}`);
        return verifyToken;
    }

    if (/\/middleware\/projectAccess$/.test(request)) {
        return {
            authorizeProjectAccess: (source, key) => tag(`project:${source}:${key}`)
        };
    }

    if (/\/controllers\//.test(request)) {
        return new Proxy({}, {
            get: (target, prop) => (typeof prop === 'string' ? tag(prop) : undefined)
        });
    }

    return originalLoad.apply(this, arguments);
};

const authRoutes = require('../routes/authRoutes');
const employeeRoutes = require('../routes/employeeRoutes');
const projectRoutes = require('../routes/projectRoutes');
const ragRoutes = require('../routes/ragRoutes');

function route(router, method, path) {
    return router.routes.find(item => item.method === method && item.path === path);
}

function tags(router, method, path) {
    const found = route(router, method, path);
    assert.ok(found, `missing route ${method.toUpperCase()} ${path}`);
    return found.handlers.slice(0, -1).map(handler => handler.tag);
}

function assertProtected(router) {
    for (const item of router.routes) {
        assert.equal(
            item.handlers[0].tag,
            'verifyToken',
            `${item.method.toUpperCase()} ${item.path} must require authentication`
        );
    }
}

test('admin login is public while password change requires authentication', () => {
    assert.deepEqual(tags(authRoutes, 'post', '/admin-login'), []);
    assert.deepEqual(tags(authRoutes, 'post', '/change-password'), ['verifyToken']);
});

test('every employee, project, and RAG route requires authentication', () => {
    assertProtected(employeeRoutes);
    assertProtected(projectRoutes);
    assertProtected(ragRoutes);
});

test('employee routes enforce PM/HR permissions', () => {
    assert.deepEqual(tags(employeeRoutes, 'get', '/'), ['verifyToken', 'roles:PM+HR']);
    assert.deepEqual(tags(employeeRoutes, 'post', '/'), ['verifyToken', 'roles:HR']);
    assert.deepEqual(tags(employeeRoutes, 'delete', '/:id'), ['verifyToken', 'roles:HR']);
});

test('project routes enforce PM-only mutations and scoped reads', () => {
    assert.deepEqual(tags(projectRoutes, 'get', '/'), ['verifyToken', 'roles:PM']);
    assert.deepEqual(tags(projectRoutes, 'get', '/user/:userId'), ['verifyToken', 'self:userId:PM']);
    assert.deepEqual(tags(projectRoutes, 'get', '/:id'), ['verifyToken', 'project:params:id']);
    assert.deepEqual(tags(projectRoutes, 'post', '/'), ['verifyToken', 'roles:PM']);
    assert.deepEqual(tags(projectRoutes, 'post', '/recommend'), ['verifyToken', 'roles:PM']);
    assert.deepEqual(tags(projectRoutes, 'put', '/:id'), ['verifyToken', 'roles:PM']);
    assert.deepEqual(tags(projectRoutes, 'put', '/:id/allocation'), ['verifyToken', 'project:params:id']);
    assert.deepEqual(tags(projectRoutes, 'delete', '/:id'), ['verifyToken', 'roles:PM']);
});

test('RAG routes scope analysis to the project and admin actions to PM', () => {
    assert.deepEqual(tags(ragRoutes, 'post', '/recommend-members'), ['verifyToken', 'roles:PM']);
    assert.deepEqual(tags(ragRoutes, 'post', '/analyze-project'), ['verifyToken', 'project:body:project_id']);
    assert.deepEqual(tags(ragRoutes, 'post', '/project-summary'), ['verifyToken', 'project:body:project_id']);
    assert.deepEqual(tags(ragRoutes, 'post', '/sync-employees'), ['verifyToken', 'roles:PM']);
});

test.after(() => {
    Module._load = originalLoad;
});
