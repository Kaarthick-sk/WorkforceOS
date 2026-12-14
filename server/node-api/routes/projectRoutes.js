const express = require('express');
const router = express.Router();
const {
    getProjects,
    getProjectById,
    getProjectByUser,
    createProject,
    updateProject,
    deleteProject,
    recommendTeam,
    updateAllocation
} = require('../controllers/projectController');
const { verifyToken, authorizeRoles, authorizeSelfOrRoles } = require('../middleware/authMiddleware');
const { authorizeProjectAccess } = require('../middleware/projectAccess');
const { ROLES } = require('../config/roles');

router.get('/', verifyToken, authorizeRoles(ROLES.PM), getProjects);
router.get('/user/:userId', verifyToken, authorizeSelfOrRoles('userId', [ROLES.PM]), getProjectByUser);
router.get('/:id', verifyToken, authorizeProjectAccess('params', 'id'), getProjectById);
router.post('/', verifyToken, authorizeRoles(ROLES.PM), createProject);
router.post('/recommend', verifyToken, authorizeRoles(ROLES.PM), recommendTeam);
router.put('/:id', verifyToken, authorizeRoles(ROLES.PM), updateProject);
router.put('/:id/allocation', verifyToken, authorizeProjectAccess('params', 'id'), updateAllocation);
router.delete('/:id', verifyToken, authorizeRoles(ROLES.PM), deleteProject);

module.exports = router;
