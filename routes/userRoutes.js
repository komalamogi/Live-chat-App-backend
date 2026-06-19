const express = require('express');
const router = express.Router();
const { getUsers, getMe, updateProfile } = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, getUsers);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);

module.exports = router;
