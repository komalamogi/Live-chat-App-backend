const express = require('express');
const router = express.Router();
const { getChats } = require('../controllers/chatController');
const { getMessages, sendMessage, getUnreadCount } = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, getChats);
router.get('/messages/unread', protect, getUnreadCount);
router.get('/messages/:userId', protect, getMessages);
router.post('/messages', protect, sendMessage);

module.exports = router;
