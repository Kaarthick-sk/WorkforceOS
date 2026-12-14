const axios = require('axios');
const Employee = require('../models/Employee');

function getConfig() {
    const baseURL = process.env.RAG_API;
    const secret = process.env.RAG_SHARED_SECRET;
    if (!baseURL || !secret) {
        throw new Error('RAG service is not configured');
    }
    return {
        baseURL: baseURL.replace(/\/+$/, ''),
        secret,
        timeout: Number(process.env.RAG_TIMEOUT_MS) || 15000
    };
}

async function postToRag(path, payload) {
    const { baseURL, secret, timeout } = getConfig();
    const response = await axios.post(`${baseURL}${path}`, payload, {
        timeout,
        headers: {
            'Content-Type': 'application/json',
            'X-RAG-Secret': secret
        }
    });
    return response.data;
}

async function syncEmployeesToRag() {
    // Only send fields the retrieval service needs. Email is not required.
    const employees = await Employee.find()
        .select('name skills experience role past_projects')
        .lean();

    await postToRag('/load-employees', employees);
    return { count: employees.length };
}

function recommendMembers(payload) {
    return postToRag('/recommend-members', payload);
}

function analyzeProject(payload) {
    return postToRag('/analyze-project', payload);
}

function summarizeProject(payload) {
    return postToRag('/project-summary', payload);
}

function handleRagError(res, err) {
    const timedOut = err && err.code === 'ECONNABORTED';
    // Never log the axios error object: its config contains the RAG secret.
    console.error('RAG request failed:', err && err.code ? err.code : 'request_error');
    if (timedOut) {
        return res.status(504).json({ message: 'AI service timed out' });
    }
    return res.status(503).json({ message: 'AI service unavailable' });
}

module.exports = {
    syncEmployeesToRag,
    recommendMembers,
    analyzeProject,
    summarizeProject,
    handleRagError
};
