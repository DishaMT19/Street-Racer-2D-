// Web Audio API Retro Synthwave Synthesizer and Sound Effects Engine
class RetroAudioEngine {
    constructor() {
        this.ctx = null;
        this.masterVolume = null;
        this.bgmVolume = null;
        this.sfxVolume = null;
        
        // Volumes (0.0 to 1.0)
        this.bgmVolLevel = 0.5;
        this.sfxVolLevel = 0.7;

        // Music state
        this.isPlayingBGM = false;
        this.musicInterval = null;
        this.currentStep = 0;
        
        // Engine sound nodes
        this.engineOsc = null;
        this.engineGain = null;
        this.isEngineRunning = false;
    }

    // Initialize context (must be called via user gesture like clicking play/login)
    init() {
        if (this.ctx) return;
        
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        
        this.ctx = new AudioContextClass();
        
        // Master gain node
        this.masterVolume = this.ctx.createGain();
        this.masterVolume.gain.setValueAtTime(0.8, this.ctx.currentTime);
        this.masterVolume.connect(this.ctx.destination);
        
        // Sub mixer channels
        this.bgmVolume = this.ctx.createGain();
        this.bgmVolume.gain.setValueAtTime(this.bgmVolLevel, this.ctx.currentTime);
        this.bgmVolume.connect(this.masterVolume);
        
        this.sfxVolume = this.ctx.createGain();
        this.sfxVolume.gain.setValueAtTime(this.sfxVolLevel, this.ctx.currentTime);
        this.sfxVolume.connect(this.masterVolume);
        
        console.log("Web Audio Context initialized.");
    }

    setBGMVolume(val) {
        this.bgmVolLevel = parseFloat(val) / 100;
        if (this.bgmVolume && this.ctx) {
            this.bgmVolume.gain.linearRampToValueAtTime(this.bgmVolLevel, this.ctx.currentTime + 0.1);
        }
    }

    setSFXVolume(val) {
        this.sfxVolLevel = parseFloat(val) / 100;
        if (this.sfxVolume && this.ctx) {
            this.sfxVolume.gain.linearRampToValueAtTime(this.sfxVolLevel, this.ctx.currentTime + 0.1);
        }
    }

    // --- SOUND EFFECTS ---
    
    // UI Click
    playClick() {
        this.init();
        if (!this.ctx) return;
        
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(200, this.ctx.currentTime + 0.08);
        
        gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
        
        osc.connect(gain);
        gain.connect(this.sfxVolume);
        
        osc.start();
        osc.stop(this.ctx.currentTime + 0.08);
    }

    // Coin collected sound: rapid retro chime (C5 -> E5 -> G5)
    playCoin() {
        this.init();
        if (!this.ctx) return;

        const time = this.ctx.currentTime;
        const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
        const duration = 0.08;

        notes.forEach((freq, index) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, time + index * 0.06);
            
            gain.gain.setValueAtTime(0, time + index * 0.06);
            gain.gain.linearRampToValueAtTime(0.12, time + index * 0.06 + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, time + index * 0.06 + duration);
            
            osc.connect(gain);
            gain.connect(this.sfxVolume);
            
            osc.start(time + index * 0.06);
            osc.stop(time + index * 0.06 + duration);
        });
    }

    // Nitro pick up sound (powerup)
    playPowerup() {
        this.init();
        if (!this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(900, this.ctx.currentTime + 0.3);

        gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);

        osc.connect(gain);
        gain.connect(this.sfxVolume);

        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
    }

    // Crash sound effect (explosion)
    playCrash() {
        this.init();
        if (!this.ctx) return;

        const bufferSize = this.ctx.sampleRate * 1.2; // 1.2 seconds
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        
        // Fill buffer with random values (white noise)
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseNode = this.ctx.createBufferSource();
        noiseNode.buffer = buffer;

        // Bandpass Filter to make the crash feel chunky
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(400, this.ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 1.0);
        filter.Q.setValueAtTime(3.0, this.ctx.currentTime);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 1.2);

        // Low frequency thud oscillator for impact
        const thud = this.ctx.createOscillator();
        const thudGain = this.ctx.createGain();
        thud.type = 'sawtooth';
        thud.frequency.setValueAtTime(100, this.ctx.currentTime);
        thud.frequency.linearRampToValueAtTime(10, this.ctx.currentTime + 0.3);
        thudGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
        thudGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);

        // Connections
        noiseNode.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxVolume);

        thud.connect(thudGain);
        thudGain.connect(this.sfxVolume);

        noiseNode.start();
        noiseNode.stop(this.ctx.currentTime + 1.2);
        
        thud.start();
        thud.stop(this.ctx.currentTime + 0.3);
    }

    // Nitro propulsion active sound loop
    playNitroTrigger() {
        this.init();
        if (!this.ctx) return;

        // White noise node
        const bufferSize = this.ctx.sampleRate * 0.5;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseNode = this.ctx.createBufferSource();
        noiseNode.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(800, this.ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(4000, this.ctx.currentTime + 0.4);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);

        noiseNode.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxVolume);

        noiseNode.start();
        noiseNode.stop(this.ctx.currentTime + 0.5);
    }

    // Engine sound loop management
    startEngine() {
        this.init();
        if (!this.ctx || this.isEngineRunning) return;

        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc2 = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();
        this.engineFilter = this.ctx.createBiquadFilter();

        // Standard double oscillator setup for rich synth detuned engines
        this.engineOsc.type = 'sawtooth';
        this.engineOsc2.type = 'triangle';
        
        this.engineOsc.frequency.setValueAtTime(60, this.ctx.currentTime);
        this.engineOsc2.frequency.setValueAtTime(60.5, this.ctx.currentTime);
        
        // Lowpass to shave off harsh buzzy frequencies
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.setValueAtTime(200, this.ctx.currentTime);

        this.engineGain.gain.setValueAtTime(0.08, this.ctx.currentTime);

        // Connect
        this.engineOsc.connect(this.engineFilter);
        this.engineOsc2.connect(this.engineFilter);
        this.engineFilter.connect(this.engineGain);
        this.engineGain.connect(this.sfxVolume);

        this.engineOsc.start();
        this.engineOsc2.start();
        this.isEngineRunning = true;
    }

    updateEngineSound(speed, maxSpeed, gear) {
        if (!this.isEngineRunning || !this.ctx) return;
        
        // Calculate pitch based on speed percentage
        const speedPercent = speed / Math.max(1, maxSpeed);
        
        // Emulate engine revs
        // Rev ratio ranges from 0 to 1 inside each gear's rev band
        const gearCount = 5;
        const currentGearRange = 1 / gearCount;
        const currentGearStart = (gear - 1) * currentGearRange;
        const revRatio = Math.max(0, Math.min(1, (speedPercent - currentGearStart) / currentGearRange));
        
        // Base pitch + gear factor
        const basePitch = 55 + (gear * 8); 
        const targetFreq = basePitch + (revRatio * 75);
        
        // Ramp pitch smoothly to prevent clicks
        this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.05);
        this.engineOsc2.frequency.setTargetAtTime(targetFreq * 1.01 + 0.5, this.ctx.currentTime, 0.05);
        
        // Dynamically adjust lowpass filter depending on speed (engine screams more at high revs)
        const filterFreq = 160 + (revRatio * 320);
        this.engineFilter.frequency.setTargetAtTime(filterFreq, this.ctx.currentTime, 0.05);
        
        // Volume varies slightly based on throttle
        const targetVol = 0.06 + (speedPercent * 0.05);
        this.engineGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.05);
    }

    stopEngine() {
        if (!this.isEngineRunning) return;
        try {
            this.engineOsc.stop();
            this.engineOsc2.stop();
        } catch(e) {}
        this.isEngineRunning = false;
    }

    // Purchase upgrade sound
    playUpgrade() {
        this.init();
        if (!this.ctx) return;

        const time = this.ctx.currentTime;
        const freqs = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
        
        freqs.forEach((freq, index) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, time + index * 0.07);
            
            gain.gain.setValueAtTime(0, time + index * 0.07);
            gain.gain.linearRampToValueAtTime(0.1, time + index * 0.07 + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, time + index * 0.07 + 0.15);
            
            osc.connect(gain);
            gain.connect(this.sfxVolume);
            
            osc.start(time + index * 0.07);
            osc.stop(time + index * 0.07 + 0.2);
        });
    }

    // --- RETRO SYNTHWAVE MUSIC SYNTHESIZER ---
    startBGM() {
        this.init();
        if (!this.ctx || this.isPlayingBGM) return;
        
        this.isPlayingBGM = true;
        this.currentStep = 0;
        
        // Sequence details
        // Synthwave Bassline: Driving grid sequence
        const bassPattern = [
            'C2', 'C2', 'C2', 'C2', 'Eb2', 'Eb2', 'Eb2', 'Eb2',
            'G2', 'G2', 'G2', 'G2', 'F2', 'F2', 'F2', 'F2'
        ];
        
        const noteFreqs = {
            'C2': 65.41, 'Eb2': 77.78, 'F2': 87.31, 'G2': 98.00,
            'C3': 130.81, 'D3': 146.83, 'Eb3': 155.56, 'F3': 174.61, 'G3': 196.00, 'Bb3': 233.08, 'C4': 261.63
        };

        // Melody pattern (played on step grids, sparse)
        const melodyPattern = [
            'C3', null, 'Eb3', null, 'G3', null, 'F3', null,
            'C3', null, 'Eb3', null, 'G3', 'Bb3', 'C4', null
        ];

        const stepDuration = 0.22; // 220ms per step (~136 BPM eighth notes)
        
        const scheduleNextStep = () => {
            if (!this.isPlayingBGM) return;
            
            const stepTime = this.ctx.currentTime;
            
            // 1. Play Bass note (always active for driving rhythm)
            const bassNote = bassPattern[this.currentStep % bassPattern.length];
            const bassFreq = noteFreqs[bassNote];
            this.playSynthBass(bassFreq, stepTime, stepDuration * 0.95);
            
            // 2. Play occasional lead melody
            if (this.currentStep % 2 === 0) {
                const melodyNote = melodyPattern[(this.currentStep / 2) % melodyPattern.length];
                if (melodyNote) {
                    const melodyFreq = noteFreqs[melodyNote];
                    this.playSynthLead(melodyFreq, stepTime, stepDuration * 1.5);
                }
            }
            
            // 3. Play high-hat clicks on beat subdivisions for a tempo feel
            if (this.currentStep % 4 === 2) {
                this.playSynthSnare(stepTime);
            } else if (this.currentStep % 2 === 0) {
                this.playSynthHiHat(stepTime);
            }
            
            this.currentStep++;
            
            // Queue next step
            this.musicInterval = setTimeout(scheduleNextStep, stepDuration * 1000);
        };
        
        scheduleNextStep();
        console.log("Synthwave BGM Sequencer running.");
    }

    playSynthBass(freq, time, duration) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);

        // Lowpass filter sweep
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(150, time);
        filter.frequency.exponentialRampToValueAtTime(400, time + 0.05);
        filter.frequency.exponentialRampToValueAtTime(100, time + duration);

        gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(0.18, time + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.bgmVolume);

        osc.start(time);
        osc.stop(time + duration);
    }

    playSynthLead(freq, time, duration) {
        const osc = this.ctx.createOscillator();
        const delayGain = this.ctx.createGain();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, time);
        
        // Add subtle detuned second oscillator for fat lead sound
        const oscDetuned = this.ctx.createOscillator();
        oscDetuned.type = 'square';
        oscDetuned.frequency.setValueAtTime(freq * 1.004, time);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, time);
        filter.Q.setValueAtTime(1.0, time);

        gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(0.04, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(filter);
        oscDetuned.connect(filter);
        filter.connect(gain);
        gain.connect(this.bgmVolume);

        osc.start(time);
        oscDetuned.start(time);
        
        osc.stop(time + duration);
        oscDetuned.stop(time + duration);
    }

    playSynthHiHat(time) {
        // High frequency white noise burst
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(12000, time);
        
        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
        
        osc.connect(gain);
        gain.connect(this.bgmVolume);
        
        osc.start(time);
        osc.stop(time + 0.03);
    }

    playSynthSnare(time) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(150, time);
        osc.frequency.exponentialRampToValueAtTime(50, time + 0.08);
        
        gain.gain.setValueAtTime(0.03, time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);
        
        osc.connect(gain);
        gain.connect(this.bgmVolume);
        
        osc.start(time);
        osc.stop(time + 0.1);
    }

    stopBGM() {
        if (!this.isPlayingBGM) return;
        this.isPlayingBGM = false;
        if (this.musicInterval) {
            clearTimeout(this.musicInterval);
            this.musicInterval = null;
        }
        console.log("Synthwave BGM stopped.");
    }
}

// Global Audio Engine Instance
const AUDIO = new RetroAudioEngine();
