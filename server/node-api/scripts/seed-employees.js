require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Employee = require('../models/Employee');

const SAMPLE_FILE = path.join(__dirname, '..', 'seed', 'employees.sample.json');
const AVAILABILITY = ['Available', 'Busy', 'On Leave'];

function loadEmployees() {
    let parsed;
    try {
        parsed = JSON.parse(fs.readFileSync(SAMPLE_FILE, 'utf8'));
    } catch (err) {
        throw new Error(`Could not read ${SAMPLE_FILE}: ${err.message}`);
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('Sample file must contain a non-empty JSON array');
    }

    const names = new Set();
    const emails = new Set();

    for (const [index, employee] of parsed.entries()) {
        const label = `Employee ${index + 1}`;
        if (typeof employee.name !== 'string' || !employee.name.trim()) {
            throw new Error(`${label} is missing a name`);
        }
        if (typeof employee.email !== 'string' || !employee.email.includes('@')) {
            throw new Error(`${label} is missing a valid email`);
        }
        if (typeof employee.experience !== 'number' || employee.experience < 0) {
            throw new Error(`${label} has invalid experience`);
        }
        if (!AVAILABILITY.includes(employee.availability)) {
            throw new Error(`${label} has invalid availability`);
        }

        const nameKey = employee.name.trim().toLowerCase();
        const emailKey = employee.email.trim().toLowerCase();
        if (names.has(nameKey)) throw new Error(`Duplicate employee name: ${employee.name}`);
        if (emails.has(emailKey)) throw new Error(`Duplicate employee email: ${employee.email}`);
        names.add(nameKey);
        emails.add(emailKey);
    }

    return parsed;
}

async function main() {
    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not configured in server/node-api/.env');
    }

    const employees = loadEmployees();
    await mongoose.connect(process.env.MONGO_URI);

    let inserted = 0;
    let skipped = 0;

    for (const employee of employees) {
        const document = {
            ...employee,
            name: employee.name.trim(),
            email: employee.email.trim().toLowerCase(),
            skills: (employee.skills || '').trim(),
            role: (employee.role || '').trim(),
            past_projects: (employee.past_projects || '').trim(),
            active_projects: [],
            engagement_level: 'Not Assigned'
        };

        // Upsert by email so re-running the seed never duplicates employees or
        // resets project assignments on existing records.
        const result = await Employee.updateOne(
            { email: document.email },
            { $setOnInsert: document },
            { upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );

        if (result.upsertedCount > 0) inserted += 1;
        else skipped += 1;
    }

    console.log(`Imported ${inserted} new employees.`);
    console.log(`Skipped ${skipped} employees that already existed (matched by email).`);
    console.log(`Sample file contains ${employees.length} employees.`);
    console.log('Restart the Node API so it can sync the updated employee list to the RAG service.');
}

main()
    .catch(err => {
        console.error(`Employee seed failed: ${err.message}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect().catch(() => {});
    });
