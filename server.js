const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// 托管前端静态文件（index.html 等）
app.use(express.static(path.join(__dirname)));

// 存储房间信息
const rooms = new Map(); // roomId -> { players: [socketId1, socketId2], colors: ['white','black'] }

// 生成4位随机数字房间号
function generateRoomId() {
    return Math.floor(1000 + Math.random() * 9000).toString();
}

io.on('connection', (socket) => {
    console.log('新连接：', socket.id);

    // 创建房间（房主）
    socket.on('create-room', () => {
        const roomId = generateRoomId();
        rooms.set(roomId, {
            players: [socket.id],
            colors: ['white', 'black']
        });
        socket.join(roomId);
        socket.emit('room-created', { roomId, color: 'white' });
        console.log(`房间 ${roomId} 已创建，房主 ${socket.id}`);
    });

    // 加入房间
    socket.on('join-room', (roomId) => {
        const room = rooms.get(roomId);
        if (!room) {
            socket.emit('error', '房间不存在');
            return;
        }
        if (room.players.length >= 2) {
            socket.emit('error', '房间已满');
            return;
        }
        room.players.push(socket.id);
        socket.join(roomId);
        const color = 'black';
        socket.emit('room-joined', { roomId, color });
        // 通知房主游戏开始
        socket.to(roomId).emit('game-start', { opponentColor: color });
        console.log(`房间 ${roomId} 有玩家加入，颜色 ${color}`);
    });

    // 转发走法
    socket.on('move', (data) => {
        // data: { roomId, moveData }   moveData 就是前端 executeMove 需要的参数
        const { roomId, moveData } = data;
        socket.to(roomId).emit('opponent-move', moveData);
    });

    // 断开连接处理
    socket.on('disconnect', () => {
        // 清理相关房间
        for (const [roomId, room] of rooms.entries()) {
            const index = room.players.indexOf(socket.id);
            if (index !== -1) {
                room.players.splice(index, 1);
                if (room.players.length === 0) {
                    rooms.delete(roomId);
                } else {
                    // 通知剩余玩家对手离开
                    socket.to(roomId).emit('opponent-left');
                }
                break;
            }
        }
        console.log('断开连接：', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
});