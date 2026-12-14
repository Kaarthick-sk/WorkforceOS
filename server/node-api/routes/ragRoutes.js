const express = require('express');
const router = express.Router();
const { recommendMembers, analyzeProject, projectSummary, syncEmployees } = require('../controllers/ragController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');
const { authorizeProjectAccess } = require('../middleware/projectAccess');
const { ROLES } = require('../config/roles');

router.post('/recommend-members', verifyToken, authorizeRoles(ROLES.PM), recommendMembers);
router.post('/analyze-project', verifyToken, authorizeProjectAccess('body', 'project_id'), analyzeProject);
router.post('/project-summary', verifyToken, authorizeProjectAccess('body', 'project_id'), projectSummary);
router.post('/sync-employees', verifyToken, authorizeRoles(ROLES.PM), syncEmployees);

module.exports = router;
