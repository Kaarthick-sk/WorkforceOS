const test = require('node:test');
const assert = require('node:assert/strict');
const {
    isValidObjectId,
    isNonEmptyString,
    isOptionalString,
    isValidEmail,
    escapeRegex,
    pick
} = require('../utils/validation');

test('object ids are validated as 24 hex characters', () => {
    assert.equal(isValidObjectId('507f1f77bcf86cd799439011'), true);
    assert.equal(isValidObjectId('507f1f77bcf86cd79943901'), false);
    assert.equal(isValidObjectId('zzzzzzzzzzzzzzzzzzzzzzzz'), false);
    assert.equal(isValidObjectId(null), false);
});

test('required strings must be non-empty and bounded', () => {
    assert.equal(isNonEmptyString('hello', 10), true);
    assert.equal(isNonEmptyString('   ', 10), false);
    assert.equal(isNonEmptyString('x'.repeat(11), 10), false);
    assert.equal(isNonEmptyString(5, 10), false);
});

test('optional strings allow missing values but reject wrong types', () => {
    assert.equal(isOptionalString(undefined), true);
    assert.equal(isOptionalString(null), true);
    assert.equal(isOptionalString('text'), true);
    assert.equal(isOptionalString(12), false);
});

test('emails are validated', () => {
    assert.equal(isValidEmail('person@example.com'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail('person@example'), false);
});

test('pick only returns whitelisted fields', () => {
    const body = {
        project: 'Updated',
        prob_statement: 'text',
        tl: 'Attacker',
        members: [],
        _id: 'x',
        assigned_date: '2000-01-01'
    };
    assert.deepEqual(pick(body, ['project', 'prob_statement']), {
        project: 'Updated',
        prob_statement: 'text'
    });
});

test('escapeRegex neutralizes regex metacharacters', () => {
    assert.equal(escapeRegex('a.b*c'), 'a\\.b\\*c');
});
