const GestureControl = {
    hands: null,
    camera: null,
    videoElement: null,
    canvasElement: null,
    canvasCtx: null,
    isActive: false,
    currentPrediction: null,
    onGestureDetected: null, // callback(gesture)
    cooldownTimer: null,
    lastDetectedGesture: null,
    stableFramesCount: 0,
    REQUIRED_STABLE_FRAMES: 8,

    isSupported() {
        return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    },

    init(videoSelector, canvasSelector, onGestureDetected) {
        if (!this.isSupported()) return false;

        this.videoElement = document.querySelector(videoSelector);
        this.canvasElement = document.querySelector(canvasSelector);
        this.canvasCtx = this.canvasElement.getContext('2d');
        this.onGestureDetected = onGestureDetected;

        try {
            // Initialize MediaPipe Hands
            this.hands = new Hands({
                locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
            });

            this.hands.setOptions({
                maxNumHands: 1,
                modelComplexity: 1,
                minDetectionConfidence: 0.65,
                minTrackingConfidence: 0.65
            });

            this.hands.onResults((results) => this.onResults(results));
        } catch (e) {
            console.error("MediaPipe Hands library load error:", e);
            return false;
        }

        return true;
    },

    async start() {
        if (this.isActive) return;
        this.isActive = true;
        this.videoElement.style.display = 'none';
        this.canvasElement.style.display = 'block';

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 320, height: 240, frameRate: { ideal: 24 } }
            });
            this.videoElement.srcObject = stream;
            this.videoElement.play();

            // Set up camera loop
            this.camera = new Camera(this.videoElement, {
                onFrame: async () => {
                    if (this.isActive) {
                        await this.hands.send({ image: this.videoElement });
                    }
                },
                width: 320,
                height: 240
            });
            this.camera.start();
            console.log("MediaPipe Camera started.");
        } catch (err) {
            console.error("Error opening camera:", err);
            this.isActive = false;
            this.canvasElement.style.display = 'none';
            document.getElementById('webcam-fallback-msg').innerText = "Access Blocked";
            alert("Could not access your webcam. Check browser permissions.");
        }
    },

    stop() {
        this.isActive = false;
        this.currentPrediction = null;
        this.lastDetectedGesture = null;
        this.stableFramesCount = 0;

        if (this.camera) {
            this.camera.stop();
            this.camera = null;
        }

        if (this.videoElement && this.videoElement.srcObject) {
            const tracks = this.videoElement.srcObject.getTracks();
            tracks.forEach(track => track.stop());
            this.videoElement.srcObject = null;
        }

        if (this.canvasCtx && this.canvasElement) {
            this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
            this.canvasElement.style.display = 'none';
        }
        
        console.log("Gesture tracking stopped.");
    },

    onResults(results) {
        if (!this.isActive) return;

        // Clear canvas
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

        // Draw webcam image mirrored
        this.canvasCtx.translate(this.canvasElement.width, 0);
        this.canvasCtx.scale(-1, 1);
        this.canvasCtx.drawImage(results.image, 0, 0, this.canvasElement.width, this.canvasElement.height);
        this.canvasCtx.restore();

        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            
            // Draw skeleton on top
            this.drawSkeletalMesh(landmarks);
            
            // Recognize gesture
            const gesture = this.recognizeGesture(landmarks);
            
            if (gesture) {
                // Glow text of gesture
                this.canvasCtx.save();
                this.canvasCtx.fillStyle = '#00f2fe';
                this.canvasCtx.shadowColor = '#00f2fe';
                this.canvasCtx.shadowBlur = 10;
                this.canvasCtx.font = 'bold 16px Orbitron';
                this.canvasCtx.fillText(`Gesture: ${gesture.toUpperCase()}`, 15, 30);
                this.canvasCtx.restore();

                // Stabilize prediction over frames to prevent twitching
                if (gesture === this.lastDetectedGesture) {
                    this.stableFramesCount++;
                    if (this.stableFramesCount >= this.REQUIRED_STABLE_FRAMES) {
                        this.currentPrediction = gesture;
                        if (this.onGestureDetected) {
                            this.onGestureDetected(gesture);
                        }
                    }
                } else {
                    this.lastDetectedGesture = gesture;
                    this.stableFramesCount = 0;
                }
            }
        } else {
            this.canvasCtx.save();
            this.canvasCtx.fillStyle = '#ff007f';
            this.canvasCtx.font = '14px Montserrat';
            this.canvasCtx.fillText("No Hand Detected", 15, 30);
            this.canvasCtx.restore();
            
            this.currentPrediction = null;
            this.stableFramesCount = 0;
        }
    },

    // Compute finger extension logic
    recognizeGesture(landmarks) {
        // Landmarks:
        // Wrist: 0
        // Thumb: CMC 1, MCP 2, IP 3, Tip 4
        // Index: MCP 5, PIP 6, DIP 7, Tip 8
        // Middle: MCP 9, PIP 10, DIP 11, Tip 12
        // Ring: MCP 13, PIP 14, DIP 15, Tip 16
        // Pinky: MCP 17, PIP 18, DIP 19, Tip 20

        const isExtended = (tipIdx, pipIdx, mcpIdx) => {
            // Finger is extended if the distance from wrist to tip is greater than wrist to PIP
            // Or simpler: Y coordinate of tip is above Y coordinate of PIP (assuming hand is upright)
            // To make it orientation independent, check distance from wrist (landmark 0)
            const wrist = landmarks[0];
            const tip = landmarks[tipIdx];
            const pip = landmarks[pipIdx];
            
            const distWristTip = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
            const distWristPip = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
            
            return distWristTip > distWristPip * 1.1; // 10% buffer
        };

        const indexExtended = isExtended(8, 6, 5);
        const middleExtended = isExtended(12, 10, 9);
        const ringExtended = isExtended(16, 14, 13);
        const pinkyExtended = isExtended(20, 18, 17);

        // Thumb extension logic (checks distance from Index MCP landmark 5)
        const thumbTip = landmarks[4];
        const indexMcp = landmarks[5];
        const thumbMcp = landmarks[2];
        const distThumbIndex = Math.hypot(thumbTip.x - indexMcp.x, thumbTip.y - indexMcp.y);
        const distMcpIndex = Math.hypot(thumbMcp.x - indexMcp.x, thumbMcp.y - indexMcp.y);
        const thumbExtended = distThumbIndex > distMcpIndex * 1.2;

        // Map extended fingers to choices:
        // 0 fingers = Rock
        // 1 finger (Index) = Lizard
        // 2 fingers (Index + Middle) = Scissors
        // 4 fingers (Index + Middle + Ring + Pinky) = Spock
        // 5 fingers (All) = Paper

        let extendedCount = 0;
        if (thumbExtended) extendedCount++;
        if (indexExtended) extendedCount++;
        if (middleExtended) extendedCount++;
        if (ringExtended) extendedCount++;
        if (pinkyExtended) extendedCount++;

        if (extendedCount === 0) return 'stone'; // Fist
        if (extendedCount === 1 && indexExtended) return 'lizard'; // Point finger
        if (extendedCount === 2 && indexExtended && middleExtended) return 'scissors'; // V-sign
        if (extendedCount === 4 && indexExtended && middleExtended && ringExtended && pinkyExtended) return 'spock'; // Split hand / Spock
        if (extendedCount === 5) return 'paper'; // Open hand

        // Fallbacks for slight variances
        if (extendedCount === 3) return 'scissors'; // closer to scissors
        
        return null;
    },

    // Draw cyber skeletal lines on preview canvas
    drawSkeletalMesh(landmarks) {
        const width = this.canvasElement.width;
        const height = this.canvasElement.height;
        
        // Convert to canvas coordinates (and mirror horizontally)
        const getPoint = (idx) => {
            return {
                x: (1 - landmarks[idx].x) * width,
                y: landmarks[idx].y * height
            };
        };

        const ctx = this.canvasCtx;
        ctx.save();
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 4;

        // Draw connections
        const connections = [
            // Thumb
            [0, 1], [1, 2], [2, 3], [3, 4],
            // Index
            [0, 5], [5, 6], [6, 7], [7, 8],
            // Middle
            [0, 9], [9, 10], [10, 11], [11, 12],
            // Ring
            [0, 13], [13, 14], [14, 15], [15, 16],
            // Pinky
            [0, 17], [17, 18], [18, 19], [19, 20],
            // Palm base connects
            [5, 9], [9, 13], [13, 17]
        ];

        // Draw bones
        ctx.strokeStyle = '#ff007f';
        ctx.shadowColor = '#ff007f';
        connections.forEach(([p1, p2]) => {
            const pt1 = getPoint(p1);
            const pt2 = getPoint(p2);
            ctx.beginPath();
            ctx.moveTo(pt1.x, pt1.y);
            ctx.lineTo(pt2.x, pt2.y);
            ctx.stroke();
        });

        // Draw joints
        ctx.fillStyle = '#00f2fe';
        ctx.shadowColor = '#00f2fe';
        for (let i = 0; i < 21; i++) {
            const pt = getPoint(i);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4, 0, 2 * Math.PI);
            ctx.fill();
        }

        ctx.restore();
    }
};
