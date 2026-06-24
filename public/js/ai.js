const AIEngine = {
    playerHistory: [], // stores array of move strings
    roundHistory: [], // stores array of round outcome objects: { playerMove, aiMove, result } (result: 'win', 'loss', 'draw')
    
    // Markov Matrices
    // Key: Last Move -> Next Move Counts
    markov1: {},
    // Key: Last two moves (e.g. "stone-paper") -> Next Move Counts
    markov2: {},
    // Total occurrences of each choice
    frequencies: {},
    
    reset() {
        this.playerHistory = [];
        this.roundHistory = [];
        this.markov1 = {};
        this.markov2 = {};
        this.frequencies = {};
    },

    // Record round info to train AI model dynamically
    recordRound(playerMove, aiMove, result) {
        this.playerHistory.push(playerMove);
        this.roundHistory.push({ playerMove, aiMove, result });

        // Update Frequency count
        this.frequencies[playerMove] = (this.frequencies[playerMove] || 0) + 1;

        const len = this.playerHistory.length;
        
        // Update Markov Level 1 (N=1)
        if (len >= 2) {
            const prev = this.playerHistory[len - 2];
            if (!this.markov1[prev]) {
                this.markov1[prev] = {};
            }
            this.markov1[prev][playerMove] = (this.markov1[prev][playerMove] || 0) + 1;
        }

        // Update Markov Level 2 (N=2)
        if (len >= 3) {
            const prev2 = this.playerHistory[len - 3];
            const prev1 = this.playerHistory[len - 2];
            const state = `${prev2}-${prev1}`;
            if (!this.markov2[state]) {
                this.markov2[state] = {};
            }
            this.markov2[state][playerMove] = (this.markov2[state][playerMove] || 0) + 1;
        }
    },

    // Get move list based on game mode
    getMovesForMode(mode) {
        if (mode === 'elemental') {
            return ['fire', 'water', 'earth', 'air', 'lightning'];
        } else if (mode === 'lizardSpock') {
            return ['stone', 'paper', 'scissors', 'lizard', 'spock'];
        } else {
            return ['stone', 'paper', 'scissors'];
        }
    },

    // Rules checker: Does moveA beat moveB?
    beats(moveA, moveB, mode) {
        if (moveA === moveB) return false;
        
        if (mode === 'classic' || mode === 'lizardSpock') {
            const rules = {
                stone: ['scissors', 'lizard'],
                paper: ['stone', 'spock'],
                scissors: ['paper', 'lizard'],
                lizard: ['spock', 'paper'],
                spock: ['stone', 'scissors']
            };
            return rules[moveA] && rules[moveA].includes(moveB);
        }
        
        if (mode === 'elemental') {
            const rules = {
                fire: ['air', 'lightning'],
                water: ['fire', 'earth'],
                earth: ['lightning', 'water'],
                air: ['water', 'fire'],
                lightning: ['earth', 'air']
            };
            return rules[moveA] && rules[moveA].includes(moveB);
        }
        
        return false;
    },

    // Get all options that counter a given move
    getCountersFor(move, mode) {
        const allMoves = this.getMovesForMode(mode);
        return allMoves.filter(m => this.beats(m, move, mode));
    },

    // Main prediction routine
    predictPlayerNextMove(difficulty, mode) {
        const moves = this.getMovesForMode(mode);
        const len = this.playerHistory.length;

        // Initialize probability table
        const probs = {};
        moves.forEach(m => probs[m] = 0);

        // Easy Mode: complete random
        if (difficulty === 'easy' || len === 0) {
            moves.forEach(m => probs[m] = 1 / moves.length);
            return {
                predictedMove: moves[Math.floor(Math.random() * moves.length)],
                probabilities: probs,
                modelUsed: 'random'
            };
        }

        // Medium Mode: Markov 1-Step
        if (difficulty === 'medium') {
            const lastMove = this.playerHistory[len - 1];
            const transitions = this.markov1[lastMove];
            
            if (transitions && Object.keys(transitions).length > 0) {
                let total = 0;
                Object.values(transitions).forEach(c => total += c);
                moves.forEach(m => {
                    probs[m] = (transitions[m] || 0) / total;
                });
                return this.getPredictionFromProbs(probs, 'markov1');
            }
        }

        // Hard Mode: Markov 2-Step + Frequencies
        if (difficulty === 'hard') {
            let modelUsed = 'frequency';
            let transitionFound = false;

            if (len >= 2) {
                const prev2 = this.playerHistory[len - 2];
                const prev1 = this.playerHistory[len - 1];
                const state = `${prev2}-${prev1}`;
                const transitions = this.markov2[state];

                if (transitions && Object.keys(transitions).length > 0) {
                    let total = 0;
                    Object.values(transitions).forEach(c => total += c);
                    moves.forEach(m => {
                        probs[m] = (transitions[m] || 0) / total;
                    });
                    transitionFound = true;
                    modelUsed = 'markov2';
                }
            }

            if (!transitionFound && len >= 1) {
                const lastMove = this.playerHistory[len - 1];
                const transitions = this.markov1[lastMove];
                if (transitions && Object.keys(transitions).length > 0) {
                    let total = 0;
                    Object.values(transitions).forEach(c => total += c);
                    moves.forEach(m => {
                        probs[m] = (transitions[m] || 0) / total;
                    });
                    transitionFound = true;
                    modelUsed = 'markov1';
                }
            }

            // Fallback to frequency
            if (!transitionFound) {
                let total = 0;
                Object.values(this.frequencies).forEach(c => total += c);
                moves.forEach(m => {
                    probs[m] = (this.frequencies[m] || 0) / total;
                });
            }

            return this.getPredictionFromProbs(probs, modelUsed);
        }

        // Expert Mode: Adaptive Ensemble (Markov 2 + Win-Stay-Lose-Shift + Meta Counters)
        if (difficulty === 'expert') {
            // Ensemble combinations
            const markovProbs = {};
            const freqProbs = {};
            const wslsProbs = {};

            moves.forEach(m => {
                markovProbs[m] = 0;
                freqProbs[m] = 0;
                wslsProbs[m] = 0;
            });

            // 1. Fill Markov probabilities
            let markovWeight = 0;
            if (len >= 2) {
                const prev2 = this.playerHistory[len - 2];
                const prev1 = this.playerHistory[len - 1];
                const state = `${prev2}-${prev1}`;
                const transitions = this.markov2[state];
                if (transitions && Object.keys(transitions).length > 0) {
                    let total = 0;
                    Object.values(transitions).forEach(c => total += c);
                    moves.forEach(m => markovProbs[m] = (transitions[m] || 0) / total);
                    markovWeight = 0.5;
                }
            }

            // 2. Fill Frequency probabilities
            let freqWeight = 0.2;
            let totalFreq = 0;
            Object.values(this.frequencies).forEach(c => totalFreq += c);
            if (totalFreq > 0) {
                moves.forEach(m => freqProbs[m] = (this.frequencies[m] || 0) / totalFreq);
            }

            // 3. Fill Win-Stay-Lose-Shift (WSLS) heuristics
            let wslsWeight = 0;
            if (this.roundHistory.length >= 1) {
                wslsWeight = 0.3;
                const lastRound = this.roundHistory[this.roundHistory.length - 1];
                const lastPlayerMove = lastRound.playerMove;
                
                if (lastRound.result === 'win') {
                    // Win-Stay: Player tends to repeat the winning move
                    wslsProbs[lastPlayerMove] = 0.7;
                    moves.forEach(m => {
                        if (m !== lastPlayerMove) wslsProbs[m] = 0.3 / (moves.length - 1);
                    });
                } else if (lastRound.result === 'loss') {
                    // Lose-Shift: Player tends to shift. They usually shift to what beats the AI's last move,
                    // or to what would have beaten their own move (countering themselves).
                    const countersToAi = this.getCountersFor(lastRound.aiMove, mode);
                    if (countersToAi.length > 0) {
                        countersToAi.forEach(m => wslsProbs[m] = 0.6 / countersToAi.length);
                        moves.forEach(m => {
                            if (!countersToAi.includes(m)) wslsProbs[m] = 0.4 / (moves.length - countersToAi.length);
                        });
                    }
                } else {
                    // Draw: pick a random move
                    moves.forEach(m => wslsProbs[m] = 1 / moves.length);
                }
            }

            // Merge probabilities
            const totalWeight = markovWeight + freqWeight + wslsWeight;
            moves.forEach(m => {
                probs[m] = (markovProbs[m] * markovWeight + freqProbs[m] * freqWeight + wslsProbs[m] * wslsWeight) / totalWeight;
            });

            return this.getPredictionFromProbs(probs, 'ensemble');
        }

        // Default safety fallback
        moves.forEach(m => probs[m] = 1 / moves.length);
        return { predictedMove: moves[0], probabilities: probs, modelUsed: 'fallback' };
    },

    getPredictionFromProbs(probs, modelUsed) {
        let maxProb = -1;
        let predictedMove = '';
        Object.keys(probs).forEach(m => {
            if (probs[m] > maxProb) {
                maxProb = probs[m];
                predictedMove = m;
            }
        });
        return { predictedMove, probabilities: probs, modelUsed };
    },

    // Returns choice AI should play
    chooseAIMove(difficulty, mode) {
        const moves = this.getMovesForMode(mode);
        if (difficulty === 'easy') {
            return moves[Math.floor(Math.random() * moves.length)];
        }
        
        // Predict player choice
        const prediction = this.predictPlayerNextMove(difficulty, mode);
        const playerPredictedMove = prediction.predictedMove;

        // Choose move that counters their predicted move
        const counters = this.getCountersFor(playerPredictedMove, mode);
        if (counters.length > 0) {
            // Pick a counter randomly (keeps Expert AI unpredictable in lizardspock/elemental where there are multiple counters)
            return counters[Math.floor(Math.random() * counters.length)];
        }

        return moves[Math.floor(Math.random() * moves.length)];
    },

    // Returns structural details to display as dynamic text hint
    getSmartHint(difficulty, mode) {
        if (this.playerHistory.length < 2) {
            return {
                recommendedMove: this.getMovesForMode(mode)[Math.floor(Math.random() * this.getMovesForMode(mode).length)],
                reason: "Waiting for player patterns to stabilize.",
                probability: 0,
                opponentTendency: "unpredictable"
            };
        }

        const prediction = this.predictPlayerNextMove(difficulty, mode);
        const playerPredictedMove = prediction.predictedMove;
        const prob = Math.round(prediction.probabilities[playerPredictedMove] * 100);
        const counters = this.getCountersFor(playerPredictedMove, mode);
        const recommendedMove = counters[Math.floor(Math.random() * counters.length)];

        let reason = "";
        switch (prediction.modelUsed) {
            case "markov2":
                reason = `Based on your recent 2-move sequence, you have a ${prob}% chance of playing ${playerPredictedMove.toUpperCase()}.`;
                break;
            case "markov1":
                reason = `After playing your last move, you have historically played ${playerPredictedMove.toUpperCase()} with ${prob}% probability.`;
                break;
            case "frequency":
                reason = `Your overall frequency profile shows a high bias (${prob}%) toward playing ${playerPredictedMove.toUpperCase()}.`;
                break;
            case "ensemble":
                reason = `Ensemble algorithms predict you are likely to throw ${playerPredictedMove.toUpperCase()} (${prob}% confidence).`;
                break;
            default:
                reason = "Predictive algorithms suggest this move matches current game telemetry.";
        }

        return {
            recommendedMove,
            reason,
            probability: prob,
            opponentTendency: playerPredictedMove
        };
    }
};
