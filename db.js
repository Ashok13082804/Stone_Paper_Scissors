const fs = require('fs');
const path = require('path');

let dbDriver = null;
let useFallback = false;

// Fallback JSON DB file path
const FALLBACK_DB_PATH = path.join(__dirname, 'db_fallback.json');

// Initialize Fallback JSON Database if needed
function initFallbackDB() {
    if (!fs.existsSync(FALLBACK_DB_PATH)) {
        const initialSchema = {
            users: [],
            stats: {}, // keyed by user_id
            match_history: [],
            achievements: []
        };
        fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(initialSchema, null, 2));
    }
}

function readFallbackDB() {
    initFallbackDB();
    try {
        const data = fs.readFileSync(FALLBACK_DB_PATH, 'utf8');
        return JSON.parse(data);
    } catch (e) {
        console.error("Error reading JSON fallback database, resetting:", e);
        const schema = { users: [], stats: {}, match_history: [], achievements: [] };
        fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(schema, null, 2));
        return schema;
    }
}

function writeFallbackDB(data) {
    try {
        fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error("Error writing JSON fallback database:", e);
    }
}

// Try loading SQLite3
try {
    const sqlite3 = require('sqlite3').verbose();
    const DB_PATH = path.join(__dirname, 'database.sqlite');
    
    dbDriver = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
            console.warn("SQLite3 connection error, falling back to JSON database:", err.message);
            useFallback = true;
            initFallbackDB();
        } else {
            console.log("SQLite3 database initialized successfully.");
            createSQLiteTables();
        }
    });
} catch (error) {
    console.warn("SQLite3 module not available or failed to load. Using JSON file database fallback.");
    useFallback = true;
    initFallbackDB();
}

// Create SQLite Tables
function createSQLiteTables() {
    dbDriver.serialize(() => {
        dbDriver.run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE,
                password_hash TEXT,
                xp INTEGER DEFAULT 0,
                level INTEGER DEFAULT 1,
                avatar TEXT DEFAULT 'default',
                title TEXT DEFAULT 'Rookie',
                created_at TEXT
            )
        `);

        dbDriver.run(`
            CREATE TABLE IF NOT EXISTS stats (
                user_id INTEGER PRIMARY KEY,
                games_played INTEGER DEFAULT 0,
                wins INTEGER DEFAULT 0,
                losses INTEGER DEFAULT 0,
                draws INTEGER DEFAULT 0,
                longest_streak INTEGER DEFAULT 0,
                current_streak INTEGER DEFAULT 0,
                rock_count INTEGER DEFAULT 0,
                paper_count INTEGER DEFAULT 0,
                scissors_count INTEGER DEFAULT 0,
                lizard_count INTEGER DEFAULT 0,
                spock_count INTEGER DEFAULT 0,
                fire_count INTEGER DEFAULT 0,
                water_count INTEGER DEFAULT 0,
                earth_count INTEGER DEFAULT 0,
                air_count INTEGER DEFAULT 0,
                lightning_count INTEGER DEFAULT 0,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        `);

        dbDriver.run(`
            CREATE TABLE IF NOT EXISTS match_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                opponent_name TEXT,
                mode TEXT,
                rounds_data TEXT,
                result TEXT,
                xp_earned INTEGER,
                played_at TEXT,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        `);

        dbDriver.run(`
            CREATE TABLE IF NOT EXISTS achievements (
                user_id INTEGER,
                achievement_id TEXT,
                unlocked_at TEXT,
                PRIMARY KEY(user_id, achievement_id),
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        `);
    });
}

// Database APIs
const DB = {
    // Run DB initialization tasks (primarily for external setups)
    init() {
        if (useFallback) {
            initFallbackDB();
        }
    },

    // User Operations
    createUser(username, passwordHash) {
        return new Promise((resolve, reject) => {
            const createdAt = new Date().toISOString();
            if (useFallback) {
                const db = readFallbackDB();
                if (db.users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
                    return reject(new Error("Username already exists"));
                }
                const newUser = {
                    id: db.users.length + 1,
                    username,
                    password_hash: passwordHash,
                    xp: 0,
                    level: 1,
                    avatar: 'default',
                    title: 'Rookie',
                    created_at: createdAt
                };
                db.users.push(newUser);
                db.stats[newUser.id] = {
                    user_id: newUser.id, games_played: 0, wins: 0, losses: 0, draws: 0, longest_streak: 0, current_streak: 0,
                    rock_count: 0, paper_count: 0, scissors_count: 0, lizard_count: 0, spock_count: 0,
                    fire_count: 0, water_count: 0, earth_count: 0, air_count: 0, lightning_count: 0
                };
                writeFallbackDB(db);
                resolve(newUser);
            } else {
                dbDriver.run(
                    `INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)`,
                    [username, passwordHash, createdAt],
                    function(err) {
                        if (err) {
                            if (err.message.includes("UNIQUE")) {
                                return reject(new Error("Username already exists"));
                            }
                            return reject(err);
                        }
                        const userId = this.lastID;
                        dbDriver.run(
                            `INSERT INTO stats (user_id) VALUES (?)`,
                            [userId],
                            (statErr) => {
                                if (statErr) return reject(statErr);
                                resolve({
                                    id: userId,
                                    username,
                                    password_hash: passwordHash,
                                    xp: 0,
                                    level: 1,
                                    avatar: 'default',
                                    title: 'Rookie',
                                    created_at: createdAt
                                });
                            }
                        );
                    }
                );
            }
        });
    },

    getUserByUsername(username) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
                resolve(user || null);
            } else {
                dbDriver.get(`SELECT * FROM users WHERE username = ?`, [username], (err, row) => {
                    if (err) return reject(err);
                    resolve(row || null);
                });
            }
        });
    },

    getUserById(id) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const user = db.users.find(u => u.id === parseInt(id));
                resolve(user || null);
            } else {
                dbDriver.get(`SELECT * FROM users WHERE id = ?`, [id], (err, row) => {
                    if (err) return reject(err);
                    resolve(row || null);
                });
            }
        });
    },

    updateUserProfile(id, avatar, title) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const user = db.users.find(u => u.id === parseInt(id));
                if (user) {
                    if (avatar) user.avatar = avatar;
                    if (title) user.title = title;
                    writeFallbackDB(db);
                    resolve(user);
                } else {
                    reject(new Error("User not found"));
                }
            } else {
                dbDriver.run(
                    `UPDATE users SET avatar = COALESCE(?, avatar), title = COALESCE(?, title) WHERE id = ?`,
                    [avatar, title, id],
                    (err) => {
                        if (err) return reject(err);
                        resolve(true);
                    }
                );
            }
        });
    },

    updateUserXP(id, xpGained) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const user = db.users.find(u => u.id === parseInt(id));
                if (user) {
                    user.xp += xpGained;
                    // Calculate Level: Level = floor(xp / 200) + 1
                    const newLevel = Math.floor(user.xp / 200) + 1;
                    let leveledUp = false;
                    if (newLevel > user.level) {
                        user.level = newLevel;
                        leveledUp = true;
                    }
                    writeFallbackDB(db);
                    resolve({ xp: user.xp, level: user.level, leveledUp });
                } else {
                    reject(new Error("User not found"));
                }
            } else {
                dbDriver.get(`SELECT xp, level FROM users WHERE id = ?`, [id], (err, row) => {
                    if (err) return reject(err);
                    if (!row) return reject(new Error("User not found"));
                    const newXP = row.xp + xpGained;
                    const newLevel = Math.floor(newXP / 200) + 1;
                    let leveledUp = false;
                    if (newLevel > row.level) {
                        leveledUp = true;
                    }
                    dbDriver.run(
                        `UPDATE users SET xp = ?, level = ? WHERE id = ?`,
                        [newXP, newLevel, id],
                        (updateErr) => {
                            if (updateErr) return reject(updateErr);
                            resolve({ xp: newXP, level: newLevel, leveledUp });
                        }
                    );
                });
            }
        });
    },

    // Stats Operations
    getUserStats(userId) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const stats = db.stats[userId] || {
                    user_id: parseInt(userId), games_played: 0, wins: 0, losses: 0, draws: 0, longest_streak: 0, current_streak: 0,
                    rock_count: 0, paper_count: 0, scissors_count: 0, lizard_count: 0, spock_count: 0,
                    fire_count: 0, water_count: 0, earth_count: 0, air_count: 0, lightning_count: 0
                };
                resolve(stats);
            } else {
                dbDriver.get(`SELECT * FROM stats WHERE user_id = ?`, [userId], (err, row) => {
                    if (err) return reject(err);
                    resolve(row || null);
                });
            }
        });
    },

    updateUserStats(userId, result, move) {
        return new Promise((resolve, reject) => {
            // Result: 'win', 'loss', 'draw'
            const isWin = result === 'win' ? 1 : 0;
            const isLoss = result === 'loss' ? 1 : 0;
            const isDraw = result === 'draw' ? 1 : 0;
            
            // Increment appropriate move count
            const moveCol = `${move}_count`;

            if (useFallback) {
                const db = readFallbackDB();
                if (!db.stats[userId]) {
                    db.stats[userId] = {
                        user_id: parseInt(userId), games_played: 0, wins: 0, losses: 0, draws: 0, longest_streak: 0, current_streak: 0,
                        rock_count: 0, paper_count: 0, scissors_count: 0, lizard_count: 0, spock_count: 0,
                        fire_count: 0, water_count: 0, earth_count: 0, air_count: 0, lightning_count: 0
                    };
                }
                const s = db.stats[userId];
                s.games_played++;
                if (isWin) {
                    s.wins++;
                    s.current_streak++;
                    if (s.current_streak > s.longest_streak) {
                        s.longest_streak = s.current_streak;
                    }
                } else if (isLoss) {
                    s.losses++;
                    s.current_streak = 0;
                } else {
                    s.draws++;
                }

                if (s.hasOwnProperty(moveCol)) {
                    s[moveCol]++;
                } else {
                    s[moveCol] = 1;
                }

                writeFallbackDB(db);
                resolve(s);
            } else {
                dbDriver.get(`SELECT * FROM stats WHERE user_id = ?`, [userId], (err, s) => {
                    if (err) return reject(err);
                    if (!s) return reject(new Error("Stats row not found"));

                    const newGames = s.games_played + 1;
                    const newWins = s.wins + isWin;
                    const newLosses = s.losses + isLoss;
                    const newDraws = s.draws + isDraw;
                    let newCurrentStreak = isWin ? s.current_streak + 1 : (isLoss ? 0 : s.current_streak);
                    let newLongestStreak = s.longest_streak;
                    if (newCurrentStreak > newLongestStreak) {
                        newLongestStreak = newCurrentStreak;
                    }
                    const newMoveVal = (s[moveCol] || 0) + 1;

                    dbDriver.run(
                        `UPDATE stats SET 
                            games_played = ?, wins = ?, losses = ?, draws = ?, 
                            longest_streak = ?, current_streak = ?, ${moveCol} = ? 
                         WHERE user_id = ?`,
                        [newGames, newWins, newLosses, newDraws, newLongestStreak, newCurrentStreak, newMoveVal, userId],
                        (updateErr) => {
                            if (updateErr) return reject(updateErr);
                            resolve({
                                games_played: newGames, wins: newWins, losses: newLosses, draws: newDraws,
                                longest_streak: newLongestStreak, current_streak: newCurrentStreak
                            });
                        }
                    );
                });
            }
        });
    },

    // Match History Operations
    addMatchHistory(userId, opponentName, mode, roundsData, result, xpEarned) {
        return new Promise((resolve, reject) => {
            const playedAt = new Date().toISOString();
            const roundsStr = typeof roundsData === 'object' ? JSON.stringify(roundsData) : roundsData;

            if (useFallback) {
                const db = readFallbackDB();
                const newHistory = {
                    id: db.match_history.length + 1,
                    user_id: parseInt(userId),
                    opponent_name: opponentName,
                    mode,
                    rounds_data: roundsStr,
                    result,
                    xp_earned: xpEarned,
                    played_at: playedAt
                };
                db.match_history.push(newHistory);
                writeFallbackDB(db);
                resolve(newHistory);
            } else {
                dbDriver.run(
                    `INSERT INTO match_history (user_id, opponent_name, mode, rounds_data, result, xp_earned, played_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [userId, opponentName, mode, roundsStr, result, xpEarned, playedAt],
                    function(err) {
                        if (err) return reject(err);
                        resolve({
                            id: this.lastID,
                            user_id: userId,
                            opponent_name: opponentName,
                            mode,
                            rounds_data: roundsStr,
                            result,
                            xp_earned: xpEarned,
                            played_at: playedAt
                        });
                    }
                );
            }
        });
    },

    getMatchHistory(userId) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const history = db.match_history
                    .filter(h => h.user_id === parseInt(userId))
                    .sort((a, b) => b.id - a.id)
                    .slice(0, 20);
                resolve(history);
            } else {
                dbDriver.all(
                    `SELECT * FROM match_history WHERE user_id = ? ORDER BY id DESC LIMIT 20`,
                    [userId],
                    (err, rows) => {
                        if (err) return reject(err);
                        resolve(rows || []);
                    }
                );
            }
        });
    },

    // Achievements Operations
    getAchievements(userId) {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                const userAchievements = db.achievements.filter(a => a.user_id === parseInt(userId));
                resolve(userAchievements);
            } else {
                dbDriver.all(
                    `SELECT * FROM achievements WHERE user_id = ?`,
                    [userId],
                    (err, rows) => {
                        if (err) return reject(err);
                        resolve(rows || []);
                    }
                );
            }
        });
    },

    unlockAchievement(userId, achievementId) {
        return new Promise((resolve, reject) => {
            const unlockedAt = new Date().toISOString();
            if (useFallback) {
                const db = readFallbackDB();
                const exists = db.achievements.find(a => a.user_id === parseInt(userId) && a.achievement_id === achievementId);
                if (!exists) {
                    db.achievements.push({
                        user_id: parseInt(userId),
                        achievement_id: achievementId,
                        unlocked_at: unlockedAt
                    });
                    writeFallbackDB(db);
                    resolve({ unlocked: true, achievement_id: achievementId });
                } else {
                    resolve({ unlocked: false, achievement_id: achievementId });
                }
            } else {
                dbDriver.run(
                    `INSERT OR IGNORE INTO achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)`,
                    [userId, achievementId, unlockedAt],
                    function(err) {
                        if (err) return reject(err);
                        // changes is 1 if inserted, 0 if ignored
                        resolve({ unlocked: this.changes > 0, achievement_id: achievementId });
                    }
                );
            }
        });
    },

    // Leaderboard Operations
    getLeaderboard() {
        return new Promise((resolve, reject) => {
            if (useFallback) {
                const db = readFallbackDB();
                // Merge user data and stats data
                const board = db.users.map(u => {
                    const s = db.stats[u.id] || { wins: 0, games_played: 0, longest_streak: 0 };
                    return {
                        user_id: u.id,
                        username: u.username,
                        xp: u.xp,
                        level: u.level,
                        avatar: u.avatar,
                        title: u.title,
                        wins: s.wins,
                        games_played: s.games_played,
                        longest_streak: s.longest_streak,
                        win_rate: s.games_played > 0 ? Math.round((s.wins / s.games_played) * 100) : 0
                    };
                }).sort((a, b) => b.xp - a.xp).slice(0, 50);
                resolve(board);
            } else {
                dbDriver.all(
                    `SELECT u.id as user_id, u.username, u.xp, u.level, u.avatar, u.title, 
                            s.wins, s.games_played, s.longest_streak
                     FROM users u
                     LEFT JOIN stats s ON u.id = s.user_id
                     ORDER BY u.xp DESC LIMIT 50`,
                    [],
                    (err, rows) => {
                        if (err) return reject(err);
                        const processed = rows.map(r => ({
                            ...r,
                            win_rate: r.games_played > 0 ? Math.round((r.wins / r.games_played) * 100) : 0
                        }));
                        resolve(processed);
                    }
                );
            }
        });
    }
};

module.exports = DB;
