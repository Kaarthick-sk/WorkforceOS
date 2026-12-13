const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const nodeDir = path.join(root, 'server', 'node-api');
const pyDir = path.join(root, 'server', 'rag-python');

const files = {
    nodeEnv: path.join(nodeDir, '.env'),
    nodeExample: path.join(nodeDir, '.env.example'),
    pyEnv: path.join(pyDir, '.env'),
    pyExample: path.join(pyDir, '.env.example')
};

function readValue(file, key) {
    if (!fs.existsSync(file)) return null;
    const text = fs.readFileSync(file, 'utf8');
    const match = text.match(new RegExp(`^${key}=(.*)$`, 'm'));
    return match ? match[1].trim() : null;
}

function readSecret(file) {
    return readValue(file, 'RAG_SHARED_SECRET');
}

function isUsable(value) {
    return Boolean(value) && !value.startsWith('replace_with');
}

function writeValue(file, key, value) {
    if (!fs.existsSync(file)) return;
    const text = fs.readFileSync(file, 'utf8');
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    fs.writeFileSync(
        file,
        pattern.test(text)
            ? text.replace(pattern, `${key}=${value}`)
            : `${text.trimEnd()}\n${key}=${value}\n`
    );
}

function createFromExample(target, example, replacements) {
    if (fs.existsSync(target)) return false;
    if (!fs.existsSync(example)) {
        throw new Error(`Missing ${path.relative(root, example)}`);
    }

    let text = fs.readFileSync(example, 'utf8');
    for (const [key, value] of Object.entries(replacements)) {
        const pattern = new RegExp(`^${key}=.*$`, 'm');
        text = pattern.test(text)
            ? text.replace(pattern, `${key}=${value}`)
            : `${text.trimEnd()}\n${key}=${value}\n`;
    }

    fs.writeFileSync(target, text);
    return true;
}

function main() {
    // Reuse an existing real secret so previously issued state keeps working.
    const sharedSecret = [readSecret(files.nodeEnv), readSecret(files.pyEnv)].find(isUsable)
        || crypto.randomBytes(32).toString('hex');
    const jwtSecret = crypto.randomBytes(48).toString('hex');

    const createdNode = createFromExample(files.nodeEnv, files.nodeExample, {
        JWT_SECRET: jwtSecret,
        RAG_SHARED_SECRET: sharedSecret
    });

    const createdPython = createFromExample(files.pyEnv, files.pyExample, {
        RAG_SHARED_SECRET: sharedSecret
    });

    console.log(createdNode ? 'Created server/node-api/.env' : 'Kept existing server/node-api/.env');
    console.log(createdPython ? 'Created server/rag-python/.env' : 'Kept existing server/rag-python/.env');

    if (!isUsable(readValue(files.nodeEnv, 'JWT_SECRET'))) {
        writeValue(files.nodeEnv, 'JWT_SECRET', jwtSecret);
        console.log('Generated a new JWT_SECRET (existing value was missing or a placeholder).');
    }

    if (!isUsable(readSecret(files.nodeEnv))) {
        writeValue(files.nodeEnv, 'RAG_SHARED_SECRET', sharedSecret);
        console.log('Set RAG_SHARED_SECRET in server/node-api/.env.');
    }

    if (readSecret(files.pyEnv) !== sharedSecret) {
        // The Node API is the caller, so its secret is authoritative.
        writeValue(files.pyEnv, 'RAG_SHARED_SECRET', sharedSecret);
        console.log('Aligned RAG_SHARED_SECRET in server/rag-python/.env with the Node API value.');
    }
}

try {
    main();
} catch (err) {
    console.error(`Env setup failed: ${err.message}`);
    process.exit(1);
}
