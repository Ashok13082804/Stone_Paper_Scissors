const VoiceControl = {
    recognition: null,
    isActive: false,
    onMoveCallback: null,

    isSupported() {
        return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    },

    init(onMoveCallback) {
        if (!this.isSupported()) return false;
        
        this.onMoveCallback = onMoveCallback;
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.recognition = new SpeechRecognition();
        
        this.recognition.continuous = true;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event) => {
            const last = event.results.length - 1;
            const text = event.results[last][0].transcript.trim().toLowerCase();
            console.log("Speech recognized:", text);
            this.processSpeechText(text);
        };

        this.recognition.onend = () => {
            if (this.isActive) {
                // Keep listening if user didn't explicitly toggle off
                try {
                    this.recognition.start();
                } catch (e) {
                    console.warn("Speech recognition restart failed:", e);
                }
            }
        };

        this.recognition.onerror = (event) => {
            console.error("Speech recognition error:", event.error);
            if (event.error === 'not-allowed') {
                this.isActive = false;
                alert("Microphone permission denied. Please allow camera/microphone access in your browser settings.");
            }
        };

        return true;
    },

    start() {
        if (!this.recognition) return;
        this.isActive = true;
        try {
            this.recognition.start();
            console.log("Speech recognition started.");
        } catch (e) {
            console.error(e);
        }
    },

    stop() {
        if (!this.recognition) return;
        this.isActive = false;
        try {
            this.recognition.stop();
            console.log("Speech recognition stopped.");
        } catch (e) {
            console.error(e);
        }
    },

    processSpeechText(text) {
        // Map common words
        const keywords = {
            'stone': 'stone',
            'rock': 'stone',
            'paper': 'paper',
            'scissors': 'scissors',
            'lizard': 'lizard',
            'spock': 'spock',
            'star trek': 'spock',
            'fire': 'fire',
            'water': 'water',
            'earth': 'earth',
            'air': 'air',
            'lightning': 'lightning',
            'thunder': 'lightning'
        };

        const words = text.split(' ');
        for (const word of words) {
            if (keywords[word]) {
                if (this.onMoveCallback) {
                    this.onMoveCallback(keywords[word]);
                    // play pitch swipe on success
                    if (typeof SoundEngine !== 'undefined') SoundEngine.playSwipe();
                }
                break;
            }
        }
    }
};
