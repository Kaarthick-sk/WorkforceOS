const express = require('express');
const router = express.Router();
const { getEmployees, createEmployee, deleteEmployee } = require('../controllers/employeeController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');
const { ROLES } = require('../config/roles');

router.get('/', verifyToken, authorizeRoles(ROLES.PM, ROLES.HR), getEmployees);
router.post('/', verifyToken, authorizeRoles(ROLES.HR), createEmployee);
router.delete('/:id', verifyToken, authorizeRoles(ROLES.HR), deleteEmployee);

module.exports = router;
