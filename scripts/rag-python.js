#!/usr/bin/env node
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ragDir = path.resolve(__dirname, '..', 'server', 'rag-python');

function resolvePython() {
    if (process.env.PYTHON) return process.env.PYTHON;

    const venvPython = process.platform === 'win32'
        ? path.join(ragDir, '.venv', 'Scripts', 'python.exe')
        : path.join(ragDir, '.venv', 'bin', 'python');

    if (fs.existsSync(venvPython)) return venvPython;

    console.error('Python venv not found at server/rag-python/.venv');
    console.error('Create it with:');
    console.error('  cd server/rag-python');
    console.error('  python -m venv .venv');
    console.error('  .venv\\Scripts\\pip install -r requirements.txt');
    process.exit(1);
}

const child = spawn(resolvePython(), process.argv.slice(2), {
    cwd: ragDir,
    env: {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8'
    },
    stdio: 'inherit'
});

function stop(signal) {
    if (!child.killed) child.kill(signal);
}

process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));

child.on('error', err => {
    console.error(`Could not start Python: ${err.message}`);
    process.exit(1);
});

child.on('exit', (code, signal) => {
    if (signal) process.exit(1);
    process.exit(code ?? 0);
});
