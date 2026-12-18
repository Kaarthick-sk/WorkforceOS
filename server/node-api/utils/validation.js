const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidObjectId(value) {
    return typeof value === 'string' && OBJECT_ID_RE.test(value);
}

function isNonEmptyString(value, maxLength = 500) {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

function isOptionalString(value, maxLength = 5000) {
    return value === undefined || value === null ||
        (typeof value === 'string' && value.length <= maxLength);
}

function isOptionalDateString(value, { allowPast = true } = {}) {
    if (value === undefined || value === null || value === '') return true;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
    if (!allowPast) {
        const now = new Date();
        const offsetMs = now.getTimezoneOffset() * 60000;
        const today = new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
        if (value < today) return false;
    }
    return true;
}

function isValidEmail(value) {
    return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value.trim());
}

function isOneOf(value, allowed) {
    return allowed.includes(value);
}

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pick(source, keys) {
    const result = {};
    if (!source || typeof source !== 'object') return result;
    for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(source, key)) {
            result[key] = source[key];
        }
    }
    return result;
}

module.exports = {
    isValidObjectId,
    isNonEmptyString,
    isOptionalString,
    isOptionalDateString,
    isValidEmail,
    isOneOf,
    escapeRegex,
    pick
};
