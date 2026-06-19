const Message = require('../models/Message');
const User = require('../models/User');

// GET /api/chats - get list of conversations (users we've chatted with)
const getChats = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    const messages = await Message.find({
      $or: [{ sender: currentUserId }, { receiver: currentUserId }]
    }).sort({ createdAt: -1 });

    const contactIds = new Set();
    messages.forEach(msg => {
      const otherId = msg.sender.toString() === currentUserId.toString()
        ? msg.receiver.toString()
        : msg.sender.toString();
      contactIds.add(otherId);
    });

    const contacts = await User.find({ _id: { $in: [...contactIds] } })
      .select('-password');

    // Attach last message to each contact
    const chatsWithLastMsg = await Promise.all(
      contacts.map(async (contact) => {
        const lastMsg = await Message.findOne({
          $or: [
            { sender: currentUserId, receiver: contact._id },
            { sender: contact._id, receiver: currentUserId }
          ]
        }).sort({ createdAt: -1 });

        const unread = await Message.countDocuments({
          sender: contact._id,
          receiver: currentUserId,
          read: false
        });

        return {
          user: contact,
          lastMessage: lastMsg,
          unreadCount: unread
        };
      })
    );

    chatsWithLastMsg.sort((a, b) => {
      const aTime = a.lastMessage?.createdAt || 0;
      const bTime = b.lastMessage?.createdAt || 0;
      return new Date(bTime) - new Date(aTime);
    });

    res.json(chatsWithLastMsg);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getChats };
