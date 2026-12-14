const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/authMiddleware');
const { ROLES } = require('../config/roles');
const { listTeamLeads, resetTeamLeadPassword } = require('../controllers/userController');

router.use(verifyToken, authorizeRoles(ROLES.PM, ROLES.HR));

router.get('/team-leads', listTeamLeads);
router.post('/team-leads/:id/reset-password', resetTeamLeadPassword);

module.exports = router;
