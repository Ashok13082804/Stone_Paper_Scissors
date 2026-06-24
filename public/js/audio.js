const SoundEngine = {
    ctx: null,
    masterGain: null,
    musicGain: null,
    sfxGain: null,
    isMuteSFX: false,
    isMuteMusic: false,
    musicIntervalId: null,
    currentTrackIndex: 0,
    isShuffling: false,

    // ============================================================
    //  22 PROCEDURAL SONGS — each with unique style & personality
    // ============================================================
    songs: [
        {
            name: "Cyber Pulse",
            bpm: 120,
            scale: [130.81, 146.83, 164.81, 196.00, 220.00, 261.63, 293.66, 329.63], // C major
            waveform: 'square',
            filterFreq: 800,
            filterType: 'bandpass',
            noteLength: 0.3,
            spacing: 400,
            attack: 0.02,
            decay: 0.25,
            gain: 0.12
        },
        {
            name: "Neon Drift",
            bpm: 80,
            scale: [110, 130.81, 146.83, 174.61, 196.00, 220.00, 261.63], // F major
            waveform: 'sine',
            filterFreq: 500,
            filterType: 'lowpass',
            noteLength: 1.2,
            spacing: 1800,
            attack: 0.8,
            decay: 1.0,
            gain: 0.13
        },
        {
            name: "Glitch Matrix",
            bpm: 160,
            scale: [233.08, 246.94, 261.63, 277.18, 293.66, 311.13, 329.63], // C chromatic frag
            waveform: 'sawtooth',
            filterFreq: 1200,
            filterType: 'highpass',
            noteLength: 0.1,
            spacing: 250,
            attack: 0.01,
            decay: 0.08,
            gain: 0.09
        },
        {
            name: "Phantom Wave",
            bpm: 70,
            scale: [138.59, 155.56, 185.00, 207.65, 233.08, 277.18], // A minor pentatonic
            waveform: 'triangle',
            filterFreq: 600,
            filterType: 'lowpass',
            noteLength: 1.5,
            spacing: 2200,
            attack: 1.0,
            decay: 1.4,
            gain: 0.14
        },
        {
            name: "Arena Stomp",
            bpm: 140,
            scale: [65.41, 73.42, 82.41, 98.00, 110.00, 130.81], // C2 bass power
            waveform: 'sawtooth',
            filterFreq: 400,
            filterType: 'lowpass',
            noteLength: 0.4,
            spacing: 350,
            attack: 0.02,
            decay: 0.35,
            gain: 0.18
        },
        {
            name: "Starfall",
            bpm: 60,
            scale: [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50], // C5 major high
            waveform: 'sine',
            filterFreq: 3000,
            filterType: 'lowpass',
            noteLength: 2.0,
            spacing: 2800,
            attack: 1.5,
            decay: 1.8,
            gain: 0.08
        },
        {
            name: "Voltage Rush",
            bpm: 175,
            scale: [220, 246.94, 261.63, 293.66, 329.63, 349.23, 392.00], // A mixolydian
            waveform: 'square',
            filterFreq: 2000,
            filterType: 'bandpass',
            noteLength: 0.18,
            spacing: 200,
            attack: 0.01,
            decay: 0.15,
            gain: 0.1
        },
        {
            name: "Ice Protocol",
            bpm: 90,
            scale: [261.63, 293.66, 311.13, 349.23, 392.00, 415.30, 466.16], // C dorian
            waveform: 'triangle',
            filterFreq: 700,
            filterType: 'lowpass',
            noteLength: 0.6,
            spacing: 900,
            attack: 0.3,
            decay: 0.5,
            gain: 0.11
        },
        {
            name: "Shadow Grid",
            bpm: 100,
            scale: [116.54, 130.81, 138.59, 155.56, 174.61, 185.00], // C# minor pentatonic
            waveform: 'sawtooth',
            filterFreq: 900,
            filterType: 'lowpass',
            noteLength: 0.5,
            spacing: 700,
            attack: 0.05,
            decay: 0.45,
            gain: 0.13
        },
        {
            name: "Solar Wind",
            bpm: 50,
            scale: [164.81, 196.00, 220.00, 246.94, 293.66, 329.63, 392.00], // E major
            waveform: 'sine',
            filterFreq: 400,
            filterType: 'lowpass',
            noteLength: 2.5,
            spacing: 3200,
            attack: 2.0,
            decay: 2.2,
            gain: 0.12
        },
        {
            name: "Battle Hymn",
            bpm: 130,
            scale: [196.00, 220.00, 246.94, 261.63, 293.66, 329.63], // G major
            waveform: 'square',
            filterFreq: 1500,
            filterType: 'bandpass',
            noteLength: 0.35,
            spacing: 500,
            attack: 0.03,
            decay: 0.3,
            gain: 0.14
        },
        {
            name: "Deep Orbit",
            bpm: 55,
            scale: [55.00, 65.41, 73.42, 82.41, 92.50, 110.00], // A1 deep bass
            waveform: 'sine',
            filterFreq: 200,
            filterType: 'lowpass',
            noteLength: 3.0,
            spacing: 4000,
            attack: 2.0,
            decay: 2.8,
            gain: 0.22
        },
        {
            name: "Crystal Code",
            bpm: 110,
            scale: [659.25, 698.46, 783.99, 880.00, 987.77, 1046.50], // E5 major high shimmer
            waveform: 'triangle',
            filterFreq: 5000,
            filterType: 'highpass',
            noteLength: 0.4,
            spacing: 600,
            attack: 0.1,
            decay: 0.35,
            gain: 0.07
        },
        {
            name: "Lava Core",
            bpm: 95,
            scale: [103.83, 116.54, 123.47, 138.59, 155.56, 164.81], // Eb minor penta
            waveform: 'sawtooth',
            filterFreq: 600,
            filterType: 'lowpass',
            noteLength: 0.55,
            spacing: 800,
            attack: 0.06,
            decay: 0.5,
            gain: 0.16
        },
        {
            name: "Neon Zen",
            bpm: 65,
            scale: [174.61, 195.99, 220.00, 261.63, 293.66], // F major pentatonic
            waveform: 'sine',
            filterFreq: 450,
            filterType: 'lowpass',
            noteLength: 1.8,
            spacing: 2500,
            attack: 1.2,
            decay: 1.6,
            gain: 0.11
        },
        {
            name: "Hex Storm",
            bpm: 155,
            scale: [311.13, 329.63, 349.23, 369.99, 392.00, 415.30], // D# cluster
            waveform: 'square',
            filterFreq: 1800,
            filterType: 'bandpass',
            noteLength: 0.15,
            spacing: 220,
            attack: 0.01,
            decay: 0.12,
            gain: 0.09
        },
        {
            name: "Aurora Run",
            bpm: 105,
            scale: [246.94, 277.18, 311.13, 369.99, 415.30, 493.88], // B dim scale
            waveform: 'triangle',
            filterFreq: 900,
            filterType: 'lowpass',
            noteLength: 0.5,
            spacing: 720,
            attack: 0.15,
            decay: 0.42,
            gain: 0.12
        },
        {
            name: "Turbo Clash",
            bpm: 190,
            scale: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25], // C major arp fast
            waveform: 'sawtooth',
            filterFreq: 2500,
            filterType: 'bandpass',
            noteLength: 0.12,
            spacing: 180,
            attack: 0.01,
            decay: 0.1,
            gain: 0.1
        },
        {
            name: "Ghost Signal",
            bpm: 75,
            scale: [233.08, 261.63, 277.18, 311.13, 349.23, 369.99], // Bb minor
            waveform: 'sine',
            filterFreq: 550,
            filterType: 'lowpass',
            noteLength: 1.1,
            spacing: 1600,
            attack: 0.7,
            decay: 0.9,
            gain: 0.13
        },
        {
            name: "Thunder Rift",
            bpm: 120,
            scale: [82.41, 98.00, 110.00, 130.81, 146.83, 164.81], // E2 power chords
            waveform: 'sawtooth',
            filterFreq: 500,
            filterType: 'lowpass',
            noteLength: 0.8,
            spacing: 1100,
            attack: 0.05,
            decay: 0.7,
            gain: 0.2
        },
        {
            name: "Nebula Dream",
            bpm: 45,
            scale: [440.00, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99], // A major slow
            waveform: 'sine',
            filterFreq: 350,
            filterType: 'lowpass',
            noteLength: 3.5,
            spacing: 5000,
            attack: 2.5,
            decay: 3.0,
            gain: 0.09
        },
        {
            name: "Final Strike",
            bpm: 145,
            scale: [220.00, 246.94, 261.63, 293.66, 329.63, 349.23, 392.00, 440.00], // Full A minor scale
            waveform: 'square',
            filterFreq: 1200,
            filterType: 'bandpass',
            noteLength: 0.28,
            spacing: 380,
            attack: 0.02,
            decay: 0.25,
            gain: 0.13
        }
    ],

    init() {
        if (this.ctx) return;
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();

            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.setValueAtTime(0.5, this.ctx.currentTime);
            this.masterGain.connect(this.ctx.destination);

            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
            this.sfxGain.connect(this.masterGain);

            this.musicGain = this.ctx.createGain();
            this.musicGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
            this.musicGain.connect(this.masterGain);

            console.log(`Procedural Audio Engine initialized. ${this.songs.length} tracks loaded.`);
        } catch (e) {
            console.error("Web Audio API not supported:", e);
        }
    },

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },

    // ============================================================
    //  SFX — Click / Tick / Swipe / Win / Loss / Tie
    // ============================================================
    playClick() {
        this.init(); this.resume();
        if (this.isMuteSFX) return;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(800, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
        osc.connect(gain); gain.connect(this.sfxGain);
        osc.start(); osc.stop(this.ctx.currentTime + 0.1);
    },

    playTick() {
        this.init(); this.resume();
        if (this.isMuteSFX) return;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1000, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05);
        osc.connect(gain); gain.connect(this.sfxGain);
        osc.start(); osc.stop(this.ctx.currentTime + 0.05);
    },

    playSwipe() {
        this.init(); this.resume();
        if (this.isMuteSFX) return;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);
        osc.connect(gain); gain.connect(this.sfxGain);
        osc.start(); osc.stop(this.ctx.currentTime + 0.25);
    },

    playWin() {
        this.init(); this.resume();
        if (this.isMuteSFX) return;
        const now = this.ctx.currentTime;
        [261.63, 329.63, 392.00, 523.25].forEach((freq, i) => {
            const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, now + i * 0.1);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.15, now + i * 0.1 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.1 + 0.4);
            osc.connect(gain); gain.connect(this.sfxGain);
            osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.4);
        });
    },

    playLoss() {
        this.init(); this.resume();
        if (this.isMuteSFX) return;
        const now = this.ctx.currentTime;
        [311.13, 293.66, 277.18, 220.00].forEach((freq, i) => {
            const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + i * 0.15);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.2, now + i * 0.15 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.15 + 0.5);
            osc.connect(gain); gain.connect(this.sfxGain);
            osc.start(now + i * 0.15); osc.stop(now + i * 0.15 + 0.5);
        });
    },

    playTie() {
        this.init(); this.resume();
        if (this.isMuteSFX) return;
        const osc1 = this.ctx.createOscillator(), osc2 = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc1.frequency.setValueAtTime(300, this.ctx.currentTime);
        osc2.frequency.setValueAtTime(303, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.35);
        osc1.connect(gain); osc2.connect(gain); gain.connect(this.sfxGain);
        osc1.start(); osc2.start();
        osc1.stop(this.ctx.currentTime + 0.35); osc2.stop(this.ctx.currentTime + 0.35);
    },

    // ============================================================
    //  MUSIC — 22 track system
    // ============================================================
    startMusic(trackIndex = this.currentTrackIndex) {
        this.init();
        this.resume();
        if (this.isMuteMusic) return;

        this.stopMusic();

        this.currentTrackIndex = trackIndex;
        const track = this.songs[this.currentTrackIndex];
        if (!track) return;

        console.log(`Now playing: [${this.currentTrackIndex + 1}/22] ${track.name}`);
        this._updateTrackDisplay();

        const playNote = () => {
            if (this.isMuteMusic || !this.ctx) return;
            const now = this.ctx.currentTime;

            // Pick a random note from the track's scale
            const freq = track.scale[Math.floor(Math.random() * track.scale.length)];

            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const filter = this.ctx.createBiquadFilter();

            osc.type = track.waveform;
            osc.frequency.setValueAtTime(freq, now);

            // Occasional vibrato on sine waves for realism
            if (track.waveform === 'sine' && Math.random() > 0.5) {
                osc.frequency.setValueAtTime(freq, now);
                osc.frequency.linearRampToValueAtTime(freq * 1.005, now + track.noteLength * 0.5);
                osc.frequency.linearRampToValueAtTime(freq, now + track.noteLength);
            }

            filter.type = track.filterType;
            filter.frequency.setValueAtTime(track.filterFreq, now);

            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(track.gain, now + track.attack);
            gain.gain.exponentialRampToValueAtTime(0.001, now + track.noteLength);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.musicGain);

            osc.start(now);
            osc.stop(now + track.noteLength + 0.1);
        };

        playNote();
        this.musicIntervalId = setInterval(playNote, track.spacing);

        // Auto-advance to next track after ~60 seconds
        this._trackAdvanceTimeout = setTimeout(() => {
            if (!this.isMuteMusic) {
                this.nextTrack();
            }
        }, 60000);
    },

    stopMusic() {
        if (this.musicIntervalId) {
            clearInterval(this.musicIntervalId);
            this.musicIntervalId = null;
        }
        if (this._trackAdvanceTimeout) {
            clearTimeout(this._trackAdvanceTimeout);
            this._trackAdvanceTimeout = null;
        }
    },

    nextTrack() {
        if (this.isShuffling) {
            let next;
            do {
                next = Math.floor(Math.random() * this.songs.length);
            } while (next === this.currentTrackIndex && this.songs.length > 1);
            this.currentTrackIndex = next;
        } else {
            this.currentTrackIndex = (this.currentTrackIndex + 1) % this.songs.length;
        }
        if (!this.isMuteMusic) {
            this.startMusic(this.currentTrackIndex);
        }
    },

    prevTrack() {
        this.currentTrackIndex = (this.currentTrackIndex - 1 + this.songs.length) % this.songs.length;
        if (!this.isMuteMusic) {
            this.startMusic(this.currentTrackIndex);
        }
    },

    playTrack(index) {
        if (index >= 0 && index < this.songs.length) {
            this.startMusic(index);
        }
    },

    toggleShuffle() {
        this.isShuffling = !this.isShuffling;
        const btn = document.getElementById('music-shuffle-btn');
        if (btn) {
            btn.style.color = this.isShuffling ? 'var(--primary)' : '';
            btn.title = this.isShuffling ? 'Shuffle: ON' : 'Shuffle: OFF';
        }
        return this.isShuffling;
    },

    setVolume(value) {
        this.init();
        if (this.masterGain) {
            this.masterGain.gain.setValueAtTime(value / 100, this.ctx.currentTime);
        }
    },

    toggleMuteSFX(mute) {
        this.isMuteSFX = mute;
    },

    toggleMuteMusic(mute) {
        this.isMuteMusic = mute;
        if (mute) {
            this.stopMusic();
        } else {
            this.startMusic(this.currentTrackIndex);
        }
    },

    // Update the now-playing display in the audio panel
    _updateTrackDisplay() {
        const track = this.songs[this.currentTrackIndex];
        const nameEl = document.getElementById('now-playing-name');
        const numEl = document.getElementById('now-playing-num');
        if (nameEl && track) nameEl.innerText = track.name;
        if (numEl && track) numEl.innerText = `${this.currentTrackIndex + 1} / ${this.songs.length}`;
        // Sync the track list highlight
        if (typeof highlightCurrentTrack === 'function') {
            highlightCurrentTrack(this.currentTrackIndex);
        }
    }
};
