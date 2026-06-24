const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const DB = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const JWT_SECRET = 'sps_super_secret_token_12345';
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize DB
DB.init();

// Middleware: Authenticate User
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) return res.status(401).json({ error: "Access token required" });
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: "Invalid or expired token" });
        req.user = user;
        next();
    });
}

// --- Auth Routes ---
app.post('/api/auth/signup', async (req, res) => {
    let { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: "Username and password required" });
    }
    username = username.trim();
    if (username.length < 3 || username.length > 15) {
        return res.status(400).json({ error: "Username must be between 3 and 15 characters" });
    }
    if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 10);
        const user = await DB.createUser(username, passwordHash);
        
        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title } });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    let { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: "Username and password required" });
    }

    try {
        const user = await DB.getUserByUsername(username.trim());
        if (!user) {
            return res.status(400).json({ error: "Invalid username or password" });
        }

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(400).json({ error: "Invalid username or password" });
        }

        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title } });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const user = await DB.getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: "User not found" });
        res.json({ id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Profile & Customization ---
app.put('/api/user/profile', authenticateToken, async (req, res) => {
    const { avatar, title } = req.body;
    try {
        await DB.updateUserProfile(req.user.id, avatar, title);
        res.json({ success: true, message: "Profile updated successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Dashboard & Analytics ---
app.get('/api/user/dashboard', authenticateToken, async (req, res) => {
    try {
        const user = await DB.getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: "User not found" });

        const stats = await DB.getUserStats(req.user.id);
        const history = await DB.getMatchHistory(req.user.id);
        const achievements = await DB.getAchievements(req.user.id);

        res.json({
            user: { id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title },
            stats,
            history,
            achievements
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/user/add-xp', authenticateToken, async (req, res) => {
    const { xp } = req.body;
    if (!xp || typeof xp !== 'number') return res.status(400).json({ error: "Invalid XP amount" });
    
    try {
        const updateResult = await DB.updateUserXP(req.user.id, xp);
        res.json(updateResult);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/user/update-stats', authenticateToken, async (req, res) => {
    const { result, move, xpEarned, opponentName, mode, roundsData } = req.body;
    // result: 'win', 'loss', 'draw'
    // move: string (e.g. 'rock', 'paper', 'scissors')
    if (!result || !move) return res.status(400).json({ error: "Result and move required" });

    try {
        const updatedStats = await DB.updateUserStats(req.user.id, result, move);
        const newHistory = await DB.addMatchHistory(req.user.id, opponentName || 'AI Opponent', mode || 'classic', roundsData || [], result, xpEarned || 0);
        const xpUpdate = await DB.updateUserXP(req.user.id, xpEarned || 0);

        // Check Achievements
        const unlockedAchievements = [];
        const currentAchievements = await DB.getAchievements(req.user.id);
        const hasAch = (id) => currentAchievements.some(a => a.achievement_id === id);

        // Achievement: first_win
        if (result === 'win' && !hasAch('first_win')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'first_win');
            if (unlock.unlocked) unlockedAchievements.push('first_win');
        }

        // Achievement: streak_3
        if (updatedStats.longest_streak >= 3 && !hasAch('streak_3')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'streak_3');
            if (unlock.unlocked) unlockedAchievements.push('streak_3');
        }

        // Achievement: streak_7
        if (updatedStats.longest_streak >= 7 && !hasAch('streak_7')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'streak_7');
            if (unlock.unlocked) unlockedAchievements.push('streak_7');
        }

        // Achievement: level_5
        if (xpUpdate.level >= 5 && !hasAch('level_5')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'level_5');
            if (unlock.unlocked) unlockedAchievements.push('level_5');
        }

        // Achievement: expert_slayer
        if (opponentName === 'Expert AI' && result === 'win' && !hasAch('expert_slayer')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'expert_slayer');
            if (unlock.unlocked) unlockedAchievements.push('expert_slayer');
        }

        res.json({
            stats: updatedStats,
            history: newHistory,
            xp: xpUpdate,
            unlockedAchievements
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Leaderboard API ---
app.get('/api/leaderboard', async (req, res) => {
    try {
        const board = await DB.getLeaderboard();
        res.json(board);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Fallback SPA Route ---
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// ==========================================
// Socket.IO Multiplayer System
// ==========================================

const rooms = {}; // Active multiplayer rooms
const matchmakingQueue = []; // Quick play queue
const userToSocket = {}; // maps user_id to socket_id for reconnects
const socketToUser = {}; // maps socket_id to user profile
const disconnectTimeouts = {}; // timeouts for reconnecting users

// Helper: Get wins/ties/losses relationships
function evaluateClash(move1, move2, gameMode) {
    if (move1 === move2) return 'draw';

    // Classic / Lizard Spock
    if (gameMode === 'classic' || gameMode === 'lizardSpock') {
        const rules = {
            stone: ['scissors', 'lizard'],
            paper: ['stone', 'spock'],
            scissors: ['paper', 'lizard'],
            lizard: ['spock', 'paper'],
            spock: ['stone', 'scissors']
        };
        // In classic mode, limit moves, but rules remain compatible
        if (rules[move1] && rules[move1].includes(move2)) {
            return 'win'; // move1 beats move2
        }
        return 'loss';
    }

    // Elemental: Fire, Water, Earth, Air, Lightning
    if (gameMode === 'elemental') {
        const rules = {
            fire: ['air', 'lightning'],
            water: ['fire', 'earth'],
            earth: ['lightning', 'water'],
            air: ['water', 'fire'],
            lightning: ['earth', 'air']
        };
        if (rules[move1] && rules[move1].includes(move2)) {
            return 'win';
        }
        return 'loss';
    }

    return 'draw';
}

io.on('connection', (socket) => {
    console.log("Client connected:", socket.id);

    // Register User Profile with Socket
    socket.on('registerUser', (user) => {
        if (!user || !user.id) return;
        
        const userId = user.id;
        userToSocket[userId] = socket.id;
        socketToUser[socket.id] = user;

        console.log(`User registered: ${user.username} (ID: ${userId})`);

        // Check if user has an active room to reconnect to
        const reconnectingRoomId = Object.keys(rooms).find(roomId => {
            const r = rooms[roomId];
            return (r.p1?.id === userId && r.p1Disconnected) || 
                   (r.p2?.id === userId && r.p2Disconnected);
        });

        if (reconnectingRoomId) {
            const room = rooms[reconnectingRoomId];
            clearTimeout(disconnectTimeouts[userId]);
            delete disconnectTimeouts[userId];

            socket.join(reconnectingRoomId);

            if (room.p1.id === userId) {
                room.p1SocketId = socket.id;
                room.p1Disconnected = false;
                console.log(`Player 1 reconnected to room ${reconnectingRoomId}`);
            } else {
                room.p2SocketId = socket.id;
                room.p2Disconnected = false;
                console.log(`Player 2 reconnected to room ${reconnectingRoomId}`);
            }

            io.to(reconnectingRoomId).emit('playerReconnected', {
                username: user.username,
                roomState: getCleanRoomState(room)
            });
        }
    });

    // Create Room
    socket.on('createRoom', (settings) => {
        const user = socketToUser[socket.id];
        if (!user) return socket.emit('errorMsg', 'Please log in first.');

        const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        rooms[roomId] = {
            id: roomId,
            mode: settings.mode || 'classic', // classic, lizardSpock, elemental
            maxRounds: settings.maxRounds || 3, // 3, 5, 999 (infinite)
            usePowerups: settings.usePowerups || false,
            p1: user,
            p1SocketId: socket.id,
            p1Choice: null,
            p1Score: 0,
            p1Powerup: null,
            p1ActivePowerup: null,
            p1ShieldActive: false,
            p1Disconnected: false,
            p2: null,
            p2SocketId: null,
            p2Choice: null,
            p2Score: 0,
            p2Powerup: null,
            p2ActivePowerup: null,
            p2ShieldActive: false,
            p2Disconnected: false,
            roundIndex: 1,
            roundsHistory: [],
            spectators: [],
            status: 'waiting', // waiting, active, finished
            timerDuration: 15, // seconds for move
            timerId: null
        };

        socket.join(roomId);
        socket.emit('roomCreated', getCleanRoomState(rooms[roomId]));
        console.log(`Room created: ${roomId} by ${user.username}`);
    });

    // Join Room
    socket.on('joinRoom', (roomId) => {
        const user = socketToUser[socket.id];
        if (!user) return socket.emit('errorMsg', 'Please log in first.');

        roomId = roomId.toUpperCase();
        const room = rooms[roomId];

        if (!room) {
            return socket.emit('errorMsg', 'Room not found.');
        }

        if (room.status !== 'waiting' && room.p1.id !== user.id && (!room.p2 || room.p2.id !== user.id)) {
            // Join as spectator instead
            return joinAsSpectator(socket, room, user);
        }

        if (room.p1.id === user.id) {
            room.p1SocketId = socket.id;
            socket.join(roomId);
            return socket.emit('roomJoined', getCleanRoomState(room));
        }

        if (!room.p2) {
            room.p2 = user;
            room.p2SocketId = socket.id;
            room.status = 'active';

            socket.join(roomId);
            io.to(roomId).emit('roomStarted', getCleanRoomState(room));
            
            // Assign random powerups at start if enabled
            if (room.usePowerups) {
                assignPowerups(room);
            }
            
            startRoundTimer(room);
            console.log(`Player 2 joined room: ${roomId}. Game started!`);
        } else if (room.p2.id === user.id) {
            room.p2SocketId = socket.id;
            socket.join(roomId);
            socket.emit('roomJoined', getCleanRoomState(room));
        } else {
            joinAsSpectator(socket, room, user);
        }
    });

    // Matchmaking (Quick Play)
    socket.on('joinMatchmaking', () => {
        const user = socketToUser[socket.id];
        if (!user) return socket.emit('errorMsg', 'Please log in first.');

        // Check if already in queue
        if (matchmakingQueue.some(q => q.user.id === user.id)) {
            return socket.emit('matchmakingStatus', 'Already in queue');
        }

        // Clean up socket queue first
        const index = matchmakingQueue.findIndex(q => q.socketId === socket.id);
        if (index !== -1) matchmakingQueue.splice(index, 1);

        matchmakingQueue.push({ user, socketId: socket.id });
        console.log(`User ${user.username} entered matchmaking queue.`);

        socket.emit('matchmakingStatus', 'searching');

        // Match players
        if (matchmakingQueue.length >= 2) {
            const player1 = matchmakingQueue.shift();
            const player2 = matchmakingQueue.shift();

            const roomId = 'QP-' + Math.random().toString(36).substring(2, 8).toUpperCase();
            rooms[roomId] = {
                id: roomId,
                mode: 'classic',
                maxRounds: 3,
                usePowerups: true, // Quickplay has powerups for fun!
                p1: player1.user,
                p1SocketId: player1.socketId,
                p1Choice: null,
                p1Score: 0,
                p1Powerup: null,
                p1ActivePowerup: null,
                p1ShieldActive: false,
                p1Disconnected: false,
                p2: player2.user,
                p2SocketId: player2.socketId,
                p2Choice: null,
                p2Score: 0,
                p2Powerup: null,
                p2ActivePowerup: null,
                p2ShieldActive: false,
                p2Disconnected: false,
                roundIndex: 1,
                roundsHistory: [],
                spectators: [],
                status: 'active',
                timerDuration: 15,
                timerId: null
            };

            const p1Socket = io.sockets.sockets.get(player1.socketId);
            const p2Socket = io.sockets.sockets.get(player2.socketId);

            if (p1Socket) p1Socket.join(roomId);
            if (p2Socket) p2Socket.join(roomId);

            assignPowerups(rooms[roomId]);
            
            io.to(roomId).emit('roomStarted', getCleanRoomState(rooms[roomId]));
            startRoundTimer(rooms[roomId]);
            console.log(`Quickplay match created: ${roomId} between ${player1.user.username} and ${player2.user.username}`);
        }
    });

    socket.on('leaveMatchmaking', () => {
        const index = matchmakingQueue.findIndex(q => q.socketId === socket.id);
        if (index !== -1) {
            matchmakingQueue.splice(index, 1);
            socket.emit('matchmakingStatus', 'idle');
            console.log("User left matchmaking queue.");
        }
    });

    // Make Choice
    socket.on('makeChoice', (choiceData) => {
        const { roomId, choice, powerupUsed } = choiceData;
        const room = rooms[roomId];
        if (!room || room.status !== 'active') return;

        const isP1 = (socket.id === room.p1SocketId);
        const isP2 = (socket.id === room.p2SocketId);
        
        if (!isP1 && !isP2) return; // Spectator cannot play

        // Handle powerups
        if (powerupUsed) {
            const hasPowerup = isP1 ? room.p1Powerup === powerupUsed : room.p2Powerup === powerupUsed;
            if (hasPowerup) {
                if (isP1) {
                    room.p1ActivePowerup = powerupUsed;
                    room.p1Powerup = null; // consume
                    if (powerupUsed === 'shield') room.p1ShieldActive = true;
                } else {
                    room.p2ActivePowerup = powerupUsed;
                    room.p2Powerup = null; // consume
                    if (powerupUsed === 'shield') room.p2ShieldActive = true;
                }
            }
        }

        // Store choice
        if (isP1) {
            room.p1Choice = choice;
        } else {
            room.p2Choice = choice;
        }

        // Notify other player that move was made (without revealing what it was, unless 'spy' powerup is active)
        const updateInfo = {
            p1MadeChoice: room.p1Choice !== null,
            p2MadeChoice: room.p2Choice !== null,
            p1ActivePowerup: room.p1ActivePowerup,
            p2ActivePowerup: room.p2ActivePowerup
        };

        // If a player uses 'spy', immediately send the opponent's choice to them
        if (room.p1ActivePowerup === 'spy' && isP1 && room.p2Choice) {
            socket.emit('spyReveal', { opponentChoice: room.p2Choice });
        } else if (room.p2ActivePowerup === 'spy' && isP2 && room.p1Choice) {
            socket.emit('spyReveal', { opponentChoice: room.p1Choice });
        }

        io.to(roomId).emit('choiceMade', updateInfo);

        // Check if both choices are submitted
        if (room.p1Choice && room.p2Choice) {
            clearTimeout(room.timerId);
            processRound(room);
        }
    });

    // Chat Message
    socket.on('chatMessage', (data) => {
        const { roomId, msg } = data;
        const user = socketToUser[socket.id];
        if (!user || !rooms[roomId]) return;

        // Anti-spam length check
        if (msg.trim().length > 100) return;

        io.to(roomId).emit('chatMsg', {
            username: user.username,
            avatar: user.avatar,
            msg: msg.trim()
        });
    });

    // Emoji reaction
    socket.on('emojiReaction', (data) => {
        const { roomId, emoji } = data;
        const user = socketToUser[socket.id];
        if (!user || !rooms[roomId]) return;

        io.to(roomId).emit('emojiReact', {
            username: user.username,
            emoji: emoji
        });
    });

    // Spectator Leave
    socket.on('leaveRoom', (roomId) => {
        socket.leave(roomId);
        const room = rooms[roomId];
        if (room) {
            room.spectators = room.spectators.filter(s => s.socketId !== socket.id);
            io.to(roomId).emit('spectatorUpdate', room.spectators.length);
        }
    });

    // Disconnect Handler
    socket.on('disconnect', () => {
        console.log("Client disconnected:", socket.id);
        const user = socketToUser[socket.id];

        // Remove from matchmaking
        const mqIndex = matchmakingQueue.findIndex(q => q.socketId === socket.id);
        if (mqIndex !== -1) matchmakingQueue.splice(mqIndex, 1);

        if (user) {
            const userId = user.id;
            delete userToSocket[userId];

            // Scan rooms user was playing in
            Object.keys(rooms).forEach(roomId => {
                const room = rooms[roomId];
                if (room.status === 'active') {
                    let isPlayer = false;

                    if (room.p1 && room.p1.id === userId) {
                        room.p1Disconnected = true;
                        isPlayer = true;
                        console.log(`Player 1 (${user.username}) disconnected from room ${roomId}. Waiting 30s...`);
                    } else if (room.p2 && room.p2.id === userId) {
                        room.p2Disconnected = true;
                        isPlayer = true;
                        console.log(`Player 2 (${user.username}) disconnected from room ${roomId}. Waiting 30s...`);
                    }

                    if (isPlayer) {
                        io.to(roomId).emit('playerDisconnected', {
                            username: user.username,
                            reconnectGraceSeconds: 30
                        });

                        // Set reconnection timer
                        disconnectTimeouts[userId] = setTimeout(() => {
                            // If still disconnected, declare remaining player winner
                            const finalRoom = rooms[roomId];
                            if (finalRoom && finalRoom.status === 'active') {
                                clearTimeout(finalRoom.timerId);
                                finalRoom.status = 'finished';

                                let winner, loser;
                                if (finalRoom.p1Disconnected) {
                                    winner = finalRoom.p2;
                                    loser = finalRoom.p1;
                                    finalRoom.p2Score = finalRoom.maxRounds; // forfeit win
                                } else {
                                    winner = finalRoom.p1;
                                    loser = finalRoom.p2;
                                    finalRoom.p1Score = finalRoom.maxRounds;
                                }

                                io.to(roomId).emit('gameFinished', {
                                    result: 'forfeit',
                                    winner: winner.username,
                                    loser: loser.username,
                                    roomState: getCleanRoomState(finalRoom)
                                });
                                
                                console.log(`Game forfeited in room ${roomId}. ${winner.username} wins.`);
                                cleanUpRoom(roomId);
                            }
                        }, 30000);
                    }
                } else if (room.status === 'waiting') {
                    if (room.p1 && room.p1.id === userId) {
                        console.log(`Waiting room host disconnected, deleting room ${roomId}`);
                        io.to(roomId).emit('roomDeleted', 'Host left the room.');
                        delete rooms[roomId];
                    }
                }
            });

            delete socketToUser[socket.id];
        }
    });
});

// Join helper
function joinAsSpectator(socket, room, user) {
    room.spectators.push({
        id: user.id,
        username: user.username,
        socketId: socket.id
    });
    socket.join(room.id);
    socket.emit('spectatingRoom', getCleanRoomState(room));
    io.to(room.id).emit('spectatorUpdate', room.spectators.length);
    console.log(`User ${user.username} joined room ${room.id} as spectator.`);
}

// Assign random powerups to players
function assignPowerups(room) {
    const powerups = ['shield', 'double', 'spy', 'thief'];
    room.p1Powerup = powerups[Math.floor(Math.random() * powerups.length)];
    room.p2Powerup = powerups[Math.floor(Math.random() * powerups.length)];
}

// Start move timer
function startRoundTimer(room) {
    if (room.status !== 'active') return;

    let timeLeft = room.timerDuration;
    io.to(room.id).emit('timerTick', timeLeft);

    if (room.timerId) clearInterval(room.timerId);

    room.timerId = setInterval(() => {
        timeLeft--;
        io.to(room.id).emit('timerTick', timeLeft);

        if (timeLeft <= 0) {
            clearInterval(room.timerId);
            
            // Auto-move: assign a random move if player has not made one
            if (!room.p1Choice) {
                const moves = room.mode === 'elemental' 
                    ? ['fire', 'water', 'earth', 'air', 'lightning']
                    : (room.mode === 'lizardSpock' ? ['stone', 'paper', 'scissors', 'lizard', 'spock'] : ['stone', 'paper', 'scissors']);
                room.p1Choice = moves[Math.floor(Math.random() * moves.length)];
            }
            if (!room.p2Choice) {
                const moves = room.mode === 'elemental'
                    ? ['fire', 'water', 'earth', 'air', 'lightning']
                    : (room.mode === 'lizardSpock' ? ['stone', 'paper', 'scissors', 'lizard', 'spock'] : ['stone', 'paper', 'scissors']);
                room.p2Choice = moves[Math.floor(Math.random() * moves.length)];
            }

            processRound(room);
        }
    }, 1000);
}

// Process round outcome
function processRound(room) {
    const p1Choice = room.p1Choice;
    const p2Choice = room.p2Choice;

    let roundResult = evaluateClash(p1Choice, p2Choice, room.mode);

    // Apply active powerups
    // 1. Thief: Steal 1 point
    if (room.p1ActivePowerup === 'thief') {
        if (room.p2Score > 0) {
            room.p2Score--;
            room.p1Score++;
        }
    }
    if (room.p2ActivePowerup === 'thief') {
        if (room.p1Score > 0) {
            room.p1Score--;
            room.p2Score++;
        }
    }

    // 2. Shield: Prevent loss
    if (roundResult === 'win' && room.p2ShieldActive) {
        roundResult = 'draw';
    } else if (roundResult === 'loss' && room.p1ShieldActive) {
        roundResult = 'draw';
    }

    // Determine round increments
    let p1Earned = 0;
    let p2Earned = 0;
    
    if (roundResult === 'win') {
        // Double points powerup
        p1Earned = room.p1ActivePowerup === 'double' ? 2 : 1;
        room.p1Score += p1Earned;
    } else if (roundResult === 'loss') {
        p2Earned = room.p2ActivePowerup === 'double' ? 2 : 1;
        room.p2Score += p2Earned;
    }

    // Save round records
    const roundRecord = {
        round: room.roundIndex,
        p1Choice,
        p2Choice,
        p1ActivePowerup: room.p1ActivePowerup,
        p2ActivePowerup: room.p2ActivePowerup,
        roundResult,
        p1Earned,
        p2Earned
    };
    room.roundsHistory.push(roundRecord);

    // Reset round states
    room.p1Choice = null;
    room.p2Choice = null;
    room.p1ActivePowerup = null;
    room.p2ActivePowerup = null;
    room.p1ShieldActive = false;
    room.p2ShieldActive = false;

    // Check match completion
    const targetWins = Math.ceil(room.maxRounds / 2);
    let matchFinished = false;
    let winnerName = null;
    let loserName = null;

    if (room.maxRounds !== 999) { // Not infinite
        if (room.p1Score >= targetWins) {
            matchFinished = true;
            winnerName = room.p1.username;
            loserName = room.p2.username;
        } else if (room.p2Score >= targetWins) {
            matchFinished = true;
            winnerName = room.p2.username;
            loserName = room.p1.username;
        } else if (room.roundIndex >= room.maxRounds) {
            // Reached max rounds, check who has higher score
            matchFinished = true;
            if (room.p1Score > room.p2Score) {
                winnerName = room.p1.username;
                loserName = room.p2.username;
            } else if (room.p2Score > room.p1Score) {
                winnerName = room.p2.username;
                loserName = room.p1.username;
            } else {
                // Sudden death! Add 1 more round
                matchFinished = false;
                room.maxRounds++; // extend by 1 round
            }
        }
    }

    // Give new powerups for next round if enabled
    if (room.usePowerups && !matchFinished) {
        assignPowerups(room);
    }

    const state = getCleanRoomState(room);

    io.to(room.id).emit('roundFinished', {
        roundRecord,
        roomState: state
    });

    if (matchFinished) {
        room.status = 'finished';
        io.to(room.id).emit('gameFinished', {
            result: winnerName ? 'complete' : 'draw',
            winner: winnerName,
            loser: loserName,
            roomState: state
        });
        console.log(`Match finished in room ${room.id}. Winner: ${winnerName}`);
        cleanUpRoom(room.id);
    } else {
        room.roundIndex++;
        startRoundTimer(room);
    }
}

// Clean up finished rooms after short delay
function cleanUpRoom(roomId) {
    setTimeout(() => {
        const room = rooms[roomId];
        if (room) {
            console.log(`Cleaning up room ${roomId}`);
            if (room.timerId) clearInterval(room.timerId);
            delete rooms[roomId];
        }
    }, 10000);
}

// Get room details without sockets
function getCleanRoomState(room) {
    return {
        id: room.id,
        mode: room.mode,
        maxRounds: room.maxRounds,
        usePowerups: room.usePowerups,
        roundIndex: room.roundIndex,
        status: room.status,
        roundsHistory: room.roundsHistory,
        p1: room.p1,
        p1Score: room.p1Score,
        p1Powerup: room.p1Powerup,
        p1Disconnected: room.p1Disconnected,
        p2: room.p2,
        p2Score: room.p2Score,
        p2Powerup: room.p2Powerup,
        p2Disconnected: room.p2Disconnected,
        spectatorsCount: room.spectators.length
    };
}

let currentPort = PORT;

function startServer() {
    server.listen(currentPort);
}

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.warn(`Port ${currentPort} is in use. Trying next port ${currentPort + 1}...`);
        currentPort++;
        server.close(() => {
            startServer();
        });
    } else {
        console.error("Server error:", err);
    }
});

server.on('listening', () => {
    console.log(`Server running on port ${currentPort}`);
});

startServer();
