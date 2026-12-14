const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ragDir = path.resolve(__dirname, '..', 'server', 'rag-python');
const venvPython = process.platform === 'win32'
    ? path.join(ragDir, '.venv', 'Scripts', 'python.exe')
    : path.join(ragDir, '.venv', 'bin', 'python');

function run(command, args) {
    console.log(`> ${command} ${args.join(' ')}`);
    const result = spawnSync(command, args, {
        cwd: ragDir,
        env: process.env,
        stdio: 'inherit'
    });

    if (result.error) {
        console.error(`Could not run ${command}: ${result.error.message}`);
        process.exit(1);
    }
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

function isAvailable(command, args) {
    const result = spawnSync(command, [...args, '--version'], { stdio: 'ignore' });
    return !result.error && result.status === 0;
}

function resolveBasePython() {
    if (process.env.PYTHON) {
        if (!isAvailable(process.env.PYTHON, [])) {
            console.error(`PYTHON is set to "${process.env.PYTHON}" but it is not runnable.`);
            process.exit(1);
        }
        return { command: process.env.PYTHON, args: [] };
    }

    const candidates = process.platform === 'win32'
        ? [{ command: 'python', args: [] }, { command: 'py', args: ['-3'] }]
        : [{ command: 'python3', args: [] }, { command: 'python', args: [] }];

    for (const candidate of candidates) {
        if (isAvailable(candidate.command, candidate.args)) return candidate;
    }

    console.error('Python 3.9+ was not found on PATH.');
    console.error('Install Python, or set PYTHON to the interpreter path and re-run.');
    process.exit(1);
}

if (!fs.existsSync(venvPython)) {
    const base = resolveBasePython();
    run(base.command, [...base.args, '-m', 'venv', '.venv']);
}

run(venvPython, ['-m', 'pip', 'install', '-r', 'requirements.txt']);
console.log('RAG dependencies installed.');
