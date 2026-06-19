const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Message = require('../models/Message');

const userSocketMap = {}; // userId -> socketId

const initSocket = (io) => {
  // Auth middleware for socket
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication error'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) return next(new Error('User not found'));

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    userSocketMap[userId] = socket.id;

    console.log(`User connected: ${socket.user.name} (${userId})`);

    // Mark user as online
    await User.findByIdAndUpdate(userId, { isOnline: true });
    io.emit('user_status', { userId, isOnline: true });

    // Send online users list
    socket.emit('online_users', Object.keys(userSocketMap));

    // Handle sending messages
    socket.on('send_message', async (data) => {
      try {
        const { receiverId, content } = data;

        const message = await Message.create({
          sender: userId,
          receiver: receiverId,
          content: content.trim()
        });

        const populated = await message.populate([
          { path: 'sender', select: 'name avatar email' },
          { path: 'receiver', select: 'name avatar email' }
        ]);

        // Send to receiver if online
        const receiverSocketId = userSocketMap[receiverId];
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('receive_message', populated);
        }

        // Confirm to sender
        socket.emit('message_sent', populated);
      } catch (err) {
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Typing indicators
    socket.on('typing_start', ({ receiverId }) => {
      const receiverSocketId = userSocketMap[receiverId];
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('typing_start', { senderId: userId });
      }
    });

    socket.on('typing_stop', ({ receiverId }) => {
      const receiverSocketId = userSocketMap[receiverId];
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('typing_stop', { senderId: userId });
      }
    });

    // Mark messages as read
    socket.on('mark_read', async ({ senderId }) => {
      await Message.updateMany(
        { sender: senderId, receiver: userId, read: false },
        { read: true }
      );
      const senderSocketId = userSocketMap[senderId];
      if (senderSocketId) {
        io.to(senderSocketId).emit('messages_read', { by: userId });
      }
    });

    // Disconnect
    socket.on('disconnect', async () => {
      delete userSocketMap[userId];
      console.log(`User disconnected: ${socket.user.name}`);

      await User.findByIdAndUpdate(userId, {
        isOnline: false,
        lastSeen: new Date()
      });

      io.emit('user_status', { userId, isOnline: false });
    });
  });
};

module.exports = { initSocket };
