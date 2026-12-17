const express = require('express');
const router = express.Router();
const { login, adminLogin, changePassword } = require('../controllers/authController');
const verifyToken = require('../middleware/authMiddleware');

router.post('/login', login);
router.post('/admin-login', adminLogin);
router.post('/change-password', verifyToken, changePassword);

module.exports = router;
