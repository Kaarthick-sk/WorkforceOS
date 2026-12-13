const Employee = require('../models/Employee');
const { syncEmployeesToRag } = require('../services/ragClient');
const {
    isValidObjectId,
    isNonEmptyString,
    isOptionalString,
    isValidEmail,
    isOneOf
} = require('../utils/validation');

const AVAILABILITY = ['Available', 'Busy', 'On Leave'];

function syncInBackground() {
    // Employee writes must not fail just because the AI service is unavailable.
    syncEmployeesToRag().catch(() => {
        console.error('RAG employee sync failed');
    });
}

// GET /api/employees
const getEmployees = async (req, res) => {
    const { eligible_tl } = req.query;
    try {
        let filter = {};
        if (eligible_tl === 'true') {
            filter = {
                active_projects: {
                    $not: {
                        $elemMatch: { role: 'TL' }
                    }
                }
            };
        }
        const employees = await Employee.find(filter).sort({ createdAt: -1 });
        res.json(employees);
    } catch (err) {
        console.error('Failed to list employees:', err.message);
        res.status(500).json({ message: 'Server error' });
    }
};

// POST /api/employees
const createEmployee = async (req, res) => {
    const { name, email, skills, experience, role, availability, past_projects } = req.body || {};

    if (!isNonEmptyString(name, 150)) {
        return res.status(400).json({ message: 'A valid employee name is required' });
    }
    if (!isValidEmail(email)) {
        return res.status(400).json({ message: 'A valid employee email is required' });
    }
    if (!isOptionalString(skills, 2000) || !isOptionalString(role, 150) ||
        !isOptionalString(past_projects, 5000)) {
        return res.status(400).json({ message: 'Invalid employee details' });
    }

    const years = experience === undefined || experience === null || experience === ''
        ? 0
        : Number(experience);
    if (!Number.isFinite(years) || years < 0 || years > 60) {
        return res.status(400).json({ message: 'Experience must be a number between 0 and 60' });
    }

    const availabilityValue = availability || 'Available';
    if (!isOneOf(availabilityValue, AVAILABILITY)) {
        return res.status(400).json({ message: 'Invalid availability value' });
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();
        const existing = await Employee.findOne({ email: normalizedEmail });
        if (existing) {
            return res.status(400).json({ message: 'Employee with this email already exists' });
        }

        const employee = new Employee({
            name: name.trim(),
            email: normalizedEmail,
            skills: typeof skills === 'string' ? skills.trim() : '',
            experience: years,
            role: typeof role === 'string' ? role.trim() : '',
            availability: availabilityValue,
            past_projects: typeof past_projects === 'string' ? past_projects.trim() : ''
        });
        await employee.save();
        syncInBackground();
        return res.status(201).json(employee);
    } catch (err) {
        if (err && err.code === 11000) {
            return res.status(400).json({ message: 'Employee with this email already exists' });
        }
        console.error('Failed to create employee:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /api/employees/:id
const deleteEmployee = async (req, res) => {
    if (!isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid employee id' });
    }
    try {
        const employee = await Employee.findByIdAndDelete(req.params.id);
        if (!employee) return res.status(404).json({ message: 'Employee not found' });
        syncInBackground();
        return res.json({ message: 'Employee deleted successfully' });
    } catch (err) {
        console.error('Failed to delete employee:', err.message);
        return res.status(500).json({ message: 'Server error' });
    }
};

module.exports = { getEmployees, createEmployee, deleteEmployee };
