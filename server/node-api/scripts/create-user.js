require('dotenv').config();
// Also support a single server/.env shared by the Node and Python services.
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');
const { ROLES, normalizeRole, isCanonicalRole } = require('../config/roles');

// Creates or updates an application account without hardcoding credentials.
// Usage (from server/node-api):
//   USER_USERNAME=... USER_PASSWORD=... USER_ROLE=PM npm run create-user
// Values are read from the environment so passwords never appear in argv.
async function main() {
    const username = (process.env.USER_USERNAME || '').trim();
    const password = process.env.USER_PASSWORD || '';
    const fullname = (process.env.USER_FULLNAME || '').trim();
    const role = normalizeRole(process.env.USER_ROLE || '');

    if (!/^[A-Za-z0-9_.-]{3,50}$/.test(username)) {
        throw new Error('USER_USERNAME must be 3-50 characters using letters, numbers, dot, underscore, or dash');
    }
    if (password.length < 8 || password.length > 128) {
        throw new Error('USER_PASSWORD must be between 8 and 128 characters');
    }
    if (!role || !isCanonicalRole(role)) {
        throw new Error(`USER_ROLE must be one of: ${Object.values(ROLES).join(', ')}`);
    }
    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not configured');
    }

    await mongoose.connect(process.env.MONGO_URI);

    const existing = await User.findOne({ username }).select('+password');
    if (existing) {
        existing.password = password;
        existing.role = role;
        if (fullname) existing.fullname = fullname;
        await existing.save();
        console.log(`Updated account "${username}" with role ${role}`);
        return;
    }

    await User.create({ username, password, fullname, role });
    console.log(`Created account "${username}" with role ${role}`);
}

main()
    .catch(err => {
        console.error(`Could not create account: ${err.message}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect().catch(() => {});
    });
