const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const state = { calls: [] };

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'axios') {
        return {
            async post(url, payload, config) {
                state.calls.push({ url, payload, config });
                return { data: { ok: true } };
            }
        };
    }
    if (request.endsWith('models/Employee')) {
        return { find: () => ({ select: () => ({ lean: async () => [] }) }) };
    }
    return originalLoad.apply(this, arguments);
};

process.env.RAG_API = 'http://localhost:8000/';
process.env.RAG_SHARED_SECRET = 'test-only-rag-secret';
process.env.RAG_TIMEOUT_MS = '1234';

const ragClient = require('../services/ragClient');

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

test.beforeEach(() => {
    state.calls = [];
});

test('Express sends the RAG secret, timeout, and a normalized URL', async () => {
    const result = await ragClient.recommendMembers({ requirements: 'React' });

    assert.deepEqual(result, { ok: true });
    assert.equal(state.calls.length, 1);
    assert.equal(state.calls[0].url, 'http://localhost:8000/recommend-members');
    assert.equal(state.calls[0].config.timeout, 1234);
    assert.equal(state.calls[0].config.headers['X-RAG-Secret'], 'test-only-rag-secret');
    assert.equal(state.calls[0].config.headers['Content-Type'], 'application/json');
});

test('employee sync sends only retrieval fields', async () => {
    await ragClient.syncEmployeesToRag();
    assert.equal(state.calls[0].url, 'http://localhost:8000/load-employees');
    assert.deepEqual(state.calls[0].payload, []);
});

test('RAG timeouts return 504 without exposing internals', async () => {
    const res = mockResponse();
    ragClient.handleRagError(res, { code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' });
    assert.equal(res.statusCode, 504);
    assert.deepEqual(res.body, { message: 'AI service timed out' });
});

test('other RAG failures return a generic 503', async () => {
    const res = mockResponse();
    ragClient.handleRagError(res, {
        message: 'connect ECONNREFUSED 127.0.0.1:8000',
        config: { headers: { 'X-RAG-Secret': 'test-only-rag-secret' } }
    });
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.body, { message: 'AI service unavailable' });
    assert.equal(JSON.stringify(res.body).includes('test-only-rag-secret'), false);
});

test('a missing RAG configuration fails closed', async () => {
    const original = process.env.RAG_API;
    delete process.env.RAG_API;
    await assert.rejects(
        () => ragClient.recommendMembers({ requirements: 'React' }),
        /not configured/
    );
    process.env.RAG_API = original;
});

test.after(() => {
    Module._load = originalLoad;
});
