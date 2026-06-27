// Street Racer 2D - Core Game Logic & Screen Manager

// Global State
let currentUser = null;
let currentCarMetadata = {};
let activeCarId = 'neon_cruiser';
let garageData = {};
let particleQuality = 'high'; // 'low' or 'high'

// Game Instance Variables
let canvas, ctx;
let gameLoopId = null;
let isGameRunning = false;
let isGamePaused = false;
let lastTime = 0;

// Game State Constants & Variables
let score = 0;
let coinsEarnedThisRun = 0;
let lives = 3;
let playerX = 400; // Road center (Canvas width = 800)
let playerY = 500;
let playerWidth = 36;
let playerHeight = 65;
let playerSpeed = 0; // MPH
let playerMaxSpeed = 0; // Calculated based on car + upgrades
let playerAccel = 0;
let playerHandling = 0;
let playerBaseSpeed = 0;

// Controls
const keys = {};

// Road and Scrolling
let roadOffset = 0;
let roadSpeed = 0;
let roadCurveAngle = 0;
let roadCurveProgress = 0;
let roadCurveTarget = 0;
let roadCurveSpeed = 0.005;

// Spawning Entities
let aiCars = [];
let collectibles = []; // Coins, Nitro canisters, Shields
let particles = [];

// Game Systems
let cameraShake = 0;
let nitroMeter = 0; // 0 to 100
let isNitroActive = false;
let nitroCooldown = 0;
let shieldActive = false;
let lastSpawnTime = 0;
let speedLines = [];

// Near-miss triggers
let activeNearMisses = []; // Array of {x, y, text, life}

// Asset Dimensions & Lanes
const LANE_WIDTH = 100;
const ROAD_WIDTH = 300;
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;

// Initialize on page load
window.addEventListener('load', () => {
    // Canvas setup
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');

    // Setup input listeners
    window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Escape', 'KeyP', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.key)) {
            // Prevent page scrolling
            if (isGameRunning && e.key !== 'Escape') {
                e.preventDefault();
            }
        }
        keys[e.key] = true;

        // Pause trigger (ESC or P)
        if (isGameRunning && (e.key === 'Escape' || e.key.toLowerCase() === 'p')) {
            togglePause();
        }
    });

    window.addEventListener('keyup', (e) => {
        keys[e.key] = false;
    });

    // Check if user session already exists
    checkSession();
});

// --- SESSION & AUTH HANDLING ---

async function checkSession() {
    try {
        const userInfo = await API.getUserInfo();
        currentUser = userInfo;
        activeCarId = userInfo.selected_car;
        garageData = userInfo.garage;
        currentCarMetadata = userInfo.car_metadata;
        updateUIProfile();
        showScreen('menu-screen');
    } catch (e) {
        // Not authenticated, show auth screen
        showScreen('auth-screen');
    }
}

function switchAuthTab(tab) {
    AUDIO.playClick();
    document.querySelectorAll('.auth-tab').forEach(b => b.classList.remove('active'));
    document.getElementById('auth-error').innerText = '';
    
    if (tab === 'login') {
        document.getElementById('tab-login').classList.add('active');
        document.getElementById('auth-submit-btn').innerText = 'INITIALIZE SYSTEM';
    } else {
        document.getElementById('tab-register').classList.add('active');
        document.getElementById('auth-submit-btn').innerText = 'REGISTER PILOT';
    }
}

async function handleAuthSubmit(e) {
    e.preventDefault();
    AUDIO.init();
    AUDIO.playClick();

    const usernameInput = document.getElementById('auth-username').value;
    const passwordInput = document.getElementById('auth-password').value;
    const isLogin = document.getElementById('tab-login').classList.contains('active');
    const errorDiv = document.getElementById('auth-error');

    errorDiv.innerText = '';
    document.getElementById('auth-submit-btn').disabled = true;

    try {
        if (isLogin) {
            await API.login(usernameInput, passwordInput);
        } else {
            await API.register(usernameInput, passwordInput);
        }
        
        // Success
        await checkSession();
        // Start background music loop after login gesture
        AUDIO.startBGM();
    } catch (err) {
        errorDiv.innerText = err.message.toUpperCase();
    } finally {
        document.getElementById('auth-submit-btn').disabled = false;
    }
}

async function logoutUser() {
    AUDIO.playClick();
    try {
        await API.logout();
        currentUser = null;
        AUDIO.stopBGM();
        showScreen('auth-screen');
    } catch (e) {
        alert('LOGOUT FAILED');
    }
}

function updateUIProfile() {
    if (!currentUser) return;
    document.getElementById('menu-username').innerText = currentUser.username.toUpperCase();
    document.getElementById('summary-coins').innerText = `${currentUser.coins} ¢`;
    document.getElementById('summary-highscore').innerText = `${currentUser.high_score} PTS`;
    
    const activeCarName = currentCarMetadata[activeCarId]?.cost === 0 
        ? 'NEON CRUISER' 
        : activeCarId.replace('_', ' ').toUpperCase();
    
    document.getElementById('summary-car').innerText = activeCarName;
    document.getElementById('garage-coins').innerText = `${currentUser.coins} ¢`;
}

// --- SCREEN NAVIGATION ---

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

// --- GARAGE LOGIC ---

function loadGarageData() {
    if (!currentUser) return;
    
    const carGrid = document.getElementById('car-grid');
    carGrid.innerHTML = '';
    
    // Generate selection list
    for (const [carId, meta] of Object.entries(currentCarMetadata)) {
        const owned = garageData[carId]?.unlocked;
        const isSelected = activeCarId === carId;
        
        const card = document.createElement('div');
        card.className = `car-card glass-panel ${isSelected ? 'selected' : ''} ${!owned ? 'locked' : ''}`;
        card.onclick = () => selectGarageCar(carId);

        // Display labels
        let labelName = carId.replace('_', ' ').toUpperCase();
        let statusText = '';
        let statusClass = '';

        if (isSelected) {
            statusText = 'DEPLOYED';
            statusClass = 'pink-text';
        } else if (owned) {
            statusText = 'OWNED';
            statusClass = 'cyan-text';
        } else {
            statusText = `BUY: ${meta.cost} ¢`;
            statusClass = 'yellow-text';
        }

        card.innerHTML = `
            <div class="car-card-icon">
                <span class="gear-indicator mini" style="border-color:${owned ? 'var(--neon-cyan)' : 'var(--text-muted)'}"></span>
            </div>
            <div class="car-card-info">
                <div class="car-card-name">${labelName}</div>
                <div class="car-card-status ${statusClass}">${statusText}</div>
            </div>
        `;
        carGrid.appendChild(card);
    }

    // Default select active car details
    selectGarageCar(activeCarId);
}

let garageSelectedCarId = null;

function selectGarageCar(carId) {
    AUDIO.playClick();
    garageSelectedCarId = carId;
    
    // Highlight active card
    document.querySelectorAll('.car-card').forEach((card, index) => {
        const keys = Object.keys(currentCarMetadata);
        if (keys[index] === carId) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });

    document.getElementById('details-empty').classList.add('hidden');
    document.getElementById('details-content').classList.remove('hidden');

    const meta = currentCarMetadata[carId];
    const data = garageData[carId];

    document.getElementById('details-car-name').innerText = carId.replace('_', ' ').toUpperCase();
    
    // Brief descriptions
    const descriptions = {
        'neon_cruiser': 'Standard balanced prototype. Optimized stability with retro chassis.',
        'cyber_drift': 'Drift-tuned handling variant. Exceptional micro-steering responsiveness.',
        'viper_synth': 'High-torque acceleration build. Rockets out of curves instantly.',
        'apex_interceptor': 'High speed endurance racer. Maximum top speed, heavier handling.'
    };
    document.getElementById('details-car-desc').innerText = descriptions[carId] || '';

    // Render stats upgrade meters
    renderUpgradeRow('speed', data?.speed_level || 1);
    renderUpgradeRow('accel', data?.accel_level || 1);
    renderUpgradeRow('handling', data?.handling_level || 1);
    renderUpgradeRow('nitro', data?.nitro_level || 1);

    // Render Mini Car Preview Canvas
    drawGarageCarPreview(carId);

    // Render buy/select action button
    const actionBtn = document.getElementById('garage-action-btn');
    actionBtn.className = 'neon-btn pulse';

    if (activeCarId === carId) {
        actionBtn.innerText = 'VEHICLE ACTIVE';
        actionBtn.disabled = true;
        actionBtn.classList.remove('cyan', 'pink');
    } else if (data?.unlocked) {
        actionBtn.innerText = 'DEPLOY VEHICLE';
        actionBtn.disabled = false;
        actionBtn.classList.add('cyan');
        actionBtn.classList.remove('pink');
    } else {
        actionBtn.innerText = `PURCHASE SYSTEM (${meta.cost} ¢)`;
        actionBtn.disabled = currentUser.coins < meta.cost;
        actionBtn.classList.add('pink');
        actionBtn.classList.remove('cyan');
    }
}

function renderUpgradeRow(stat, level) {
    document.getElementById(`level-${stat}`).innerText = `LVL ${level}`;
    
    const fillWidth = (level / 5) * 100;
    document.getElementById(`bar-${stat}`).style.width = `${fillWidth}%`;

    const upgradeBtn = document.querySelector(`.upgrade-row[data-stat="${stat}"] .upgrade-btn`);
    const costText = document.getElementById(`cost-${stat}`);

    if (level >= 5) {
        costText.innerText = 'MAX';
        upgradeBtn.disabled = true;
    } else {
        const upgradeCosts = {1: 50, 2: 100, 3: 200, 4: 400};
        const cost = upgradeCosts[level];
        costText.innerText = `${cost} ¢`;
        upgradeBtn.disabled = !garageData[garageSelectedCarId]?.unlocked || currentUser.coins < cost;
    }
}

async function handleGarageAction() {
    if (!garageSelectedCarId || !currentUser) return;
    
    const data = garageData[garageSelectedCarId];
    const meta = currentCarMetadata[garageSelectedCarId];

    if (data?.unlocked) {
        // Select owned car
        try {
            await API.selectCar(garageSelectedCarId);
            activeCarId = garageSelectedCarId;
            AUDIO.playUpgrade();
            
            // Reload
            const userInfo = await API.getUserInfo();
            currentUser = userInfo;
            garageData = userInfo.garage;
            updateUIProfile();
            loadGarageData();
        } catch(err) {
            alert('Selection failed: ' + err.message);
        }
    } else {
        // Purchase locked car
        if (currentUser.coins < meta.cost) return;
        try {
            await API.buyCar(garageSelectedCarId);
            AUDIO.playUpgrade();
            
            // Reload
            const userInfo = await API.getUserInfo();
            currentUser = userInfo;
            garageData = userInfo.garage;
            updateUIProfile();
            loadGarageData();
        } catch(err) {
            alert('Purchase failed: ' + err.message);
        }
    }
}

async function upgradeStat(stat) {
    if (!garageSelectedCarId || !currentUser) return;
    
    try {
        await API.upgradeCar(garageSelectedCarId, stat);
        AUDIO.playUpgrade();
        
        // Reload
        const userInfo = await API.getUserInfo();
        currentUser = userInfo;
        garageData = userInfo.garage;
        updateUIProfile();
        loadGarageData();
    } catch(err) {
        alert('Upgrade failed: ' + err.message);
    }
}

// Vector render mini car icon onto Garage Canvas
function drawGarageCarPreview(carId) {
    const previewCanvas = document.getElementById('garage-car-canvas');
    if (!previewCanvas) return;
    const pCtx = previewCanvas.getContext('2d');
    
    pCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    
    // Draw grid background
    pCtx.strokeStyle = 'rgba(157, 0, 255, 0.15)';
    pCtx.lineWidth = 1;
    for (let x = 0; x < previewCanvas.width; x += 15) {
        pCtx.beginPath(); pCtx.moveTo(x, 0); pCtx.lineTo(x, previewCanvas.height); pCtx.stroke();
    }
    for (let y = 0; y < previewCanvas.height; y += 15) {
        pCtx.beginPath(); pCtx.moveTo(0, y); pCtx.lineTo(previewCanvas.width, y); pCtx.stroke();
    }

    // Car base colors
    const colors = {
        'neon_cruiser': 'rgb(0, 255, 255)',      // Cyan
        'cyber_drift': 'rgb(255, 0, 127)',       // Pink
        'viper_synth': 'rgb(157, 0, 255)',       // Purple
        'apex_interceptor': 'rgb(255, 255, 0)'   // Yellow
    };
    
    const color = colors[carId] || 'white';
    
    // Draw a vector preview car (top-down view, centered, scaled up)
    const cx = previewCanvas.width / 2;
    const cy = previewCanvas.height / 2;
    const cw = 40;
    const ch = 72;

    pCtx.save();
    pCtx.translate(cx, cy);
    pCtx.rotate(Math.PI / 2); // Show horizontal on menu

    // Draw wheels
    pCtx.fillStyle = '#222';
    pCtx.strokeStyle = color;
    pCtx.lineWidth = 1.5;
    // Top-left, Top-right, Bottom-left, Bottom-right
    const wOffsets = [
        [-cw/2 - 4, -ch/3, 8, 14],
        [cw/2 - 4, -ch/3, 8, 14],
        [-cw/2 - 4, ch/3 - 8, 8, 14],
        [cw/2 - 4, ch/3 - 8, 8, 14]
    ];
    wOffsets.forEach(([wx, wy, ww, wh]) => {
        pCtx.fillRect(wx, wy, ww, wh);
        pCtx.strokeRect(wx, wy, ww, wh);
    });

    // Spoiler / Rear Wing
    pCtx.fillStyle = '#110222';
    pCtx.strokeStyle = color;
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    pCtx.moveTo(-cw/2 - 6, ch/2 - 2);
    pCtx.lineTo(cw/2 + 6, ch/2 - 2);
    pCtx.lineTo(cw/2 + 3, ch/2 + 4);
    pCtx.lineTo(-cw/2 - 3, ch/2 + 4);
    pCtx.closePath();
    pCtx.fill();
    pCtx.stroke();

    // Body
    pCtx.fillStyle = '#16082c';
    pCtx.beginPath();
    pCtx.moveTo(-cw/2, ch/2);
    pCtx.lineTo(-cw/2, -ch/6);
    pCtx.lineTo(-cw/3, -ch/2);
    pCtx.lineTo(cw/3, -ch/2);
    pCtx.lineTo(cw/2, -ch/6);
    pCtx.lineTo(cw/2, ch/2);
    pCtx.closePath();
    pCtx.fill();
    pCtx.stroke();

    // Racing stripe details
    pCtx.fillStyle = color;
    pCtx.fillRect(-cw/8, -ch/2, cw/4, ch);

    // Windshield (glass)
    pCtx.fillStyle = 'rgba(0, 255, 255, 0.4)';
    pCtx.strokeStyle = 'rgba(0, 255, 255, 0.8)';
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(-cw/3, -ch/8);
    pCtx.lineTo(-cw/4, -ch/3);
    pCtx.lineTo(cw/4, -ch/3);
    pCtx.lineTo(cw/3, -ch/8);
    pCtx.closePath();
    pCtx.fill();
    pCtx.stroke();

    // Taillights
    pCtx.fillStyle = '#ff003c';
    pCtx.shadowBlur = 10;
    pCtx.shadowColor = '#ff003c';
    pCtx.fillRect(-cw/2 + 4, ch/2 - 3, 6, 2);
    pCtx.fillRect(cw/2 - 10, ch/2 - 3, 6, 2);

    pCtx.restore();
}

// --- LEADERBOARD LOGIC ---

async function loadLeaderboard() {
    try {
        const board = await API.getLeaderboard();
        const tbody = document.getElementById('leaderboard-data');
        tbody.innerHTML = '';
        
        if (board.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="placeholder-text" style="padding: 40px 0;">NO SCORE ENTRIES REGISTERED</td></tr>`;
            return;
        }

        board.forEach((row, index) => {
            const tr = document.createElement('tr');
            if (currentUser && row.username === currentUser.username) {
                tr.className = 'current-user-row';
            }

            // Date Formatting
            const dateStr = new Date(row.timestamp).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });

            // Rank Badge formatting
            let rankDisplay = `<span class="rank-badge">${index + 1}</span>`;
            if (index === 0) rankDisplay = `<span class="rank-badge rank-1">1</span>`;
            else if (index === 1) rankDisplay = `<span class="rank-badge rank-2">2</span>`;
            else if (index === 2) rankDisplay = `<span class="rank-badge rank-3">3</span>`;

            tr.innerHTML = `
                <td>${rankDisplay}</td>
                <td>${row.username.toUpperCase()}</td>
                <td>${row.car_used.replace('_', ' ').toUpperCase()}</td>
                <td class="pink-text font-bold">${row.score.toLocaleString()}</td>
                <td class="text-muted" style="font-size:0.75rem">${dateStr}</td>
            `;
            tbody.appendChild(tr);
        });
    } catch(err) {
        console.error('Failed to load leaderboard', err);
    }
}

// --- SETTINGS LOGIC ---

function updateAudioVolume(type, val) {
    document.getElementById(`${type}-vol-display`).innerText = `${val}%`;
    if (type === 'bgm') {
        AUDIO.setBGMVolume(val);
    } else {
        AUDIO.setSFXVolume(val);
    }
}

function updateParticleLevel(level) {
    AUDIO.playClick();
    particleQuality = level;
    document.getElementById('btn-part-low').classList.remove('active');
    document.getElementById('btn-part-high').classList.remove('active');
    document.getElementById(`btn-part-${level}`).classList.add('active');
}

// --- GAMEPLAY ENGINE ---

function startGameSession() {
    AUDIO.init();
    AUDIO.playClick();
    showScreen('game-screen');
    
    // Stop Menu BGM to avoid overlapping or start fresh if muted
    AUDIO.stopBGM();
    
    // Fetch stats for active car based on garage upgrades
    const meta = currentCarMetadata[activeCarId];
    const data = garageData[activeCarId];
    
    const speedLvl = data?.speed_level || 1;
    const accelLvl = data?.accel_level || 1;
    const handlLvl = data?.handling_level || 1;
    const nitroLvl = data?.nitro_level || 1;

    // Map numerical stats (1-5 levels) to physical values
    // Max Speed: Base speed + speed upgrade levels
    playerBaseSpeed = 80 + (meta.speed * 10);
    playerMaxSpeed = playerBaseSpeed + (speedLvl * 8); // ~100 to 170 MPH
    
    // Acceleration scale
    playerAccel = 0.15 + (meta.accel * 0.04) + (accelLvl * 0.03);
    
    // Steering handling (lateral velocity multiplier)
    playerHandling = 3.5 + (meta.handling * 0.5) + (handlLvl * 0.4);

    // Reset loop attributes
    score = 0;
    coinsEarnedThisRun = 0;
    lives = 3;
    playerX = CANVAS_WIDTH / 2;
    playerY = 500;
    playerSpeed = 0;
    roadSpeed = 0;
    
    aiCars = [];
    collectibles = [];
    particles = [];
    speedLines = [];
    activeNearMisses = [];
    
    nitroMeter = 50; // starts half full
    isNitroActive = false;
    nitroCooldown = 0;
    shieldActive = false;
    
    roadCurveAngle = 0;
    roadCurveProgress = 0;
    roadCurveTarget = 0;
    
    isGameRunning = true;
    isGamePaused = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    
    // Update HUD display
    updateHUD();
    
    // Start engine sound loop
    AUDIO.startEngine();
    
    // Start background music loop
    AUDIO.startBGM();

    lastTime = performance.now();
    lastSpawnTime = lastTime;
    
    // Clear old loop
    if (gameLoopId) cancelAnimationFrame(gameLoopId);
    
    // Trigger loop
    gameLoopId = requestAnimationFrame(gameLoop);
}

function resumeGameSession() {
    isGamePaused = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    AUDIO.startEngine();
    AUDIO.startBGM();
    lastTime = performance.now();
    gameLoopId = requestAnimationFrame(gameLoop);
}

function togglePause() {
    if (!isGameRunning) return;
    
    if (isGamePaused) {
        resumeGameSession();
    } else {
        isGamePaused = true;
        document.getElementById('pause-overlay').classList.remove('hidden');
        AUDIO.stopEngine();
        AUDIO.stopBGM();
    }
}

function quitGameSession() {
    isGameRunning = false;
    isGamePaused = false;
    AUDIO.stopEngine();
    AUDIO.stopBGM();
    document.getElementById('pause-overlay').classList.add('hidden');
    if (gameLoopId) cancelAnimationFrame(gameLoopId);
    showScreen('menu-screen');
    updateUIProfile();
}

function gameLoop(time) {
    if (!isGameRunning) return;
    if (isGamePaused) return;

    const dt = (time - lastTime) / 1000;
    lastTime = time;

    // Process physical physics inputs
    updatePhysics(dt, time);
    
    // Draw canvas components
    drawGame(time);

    gameLoopId = requestAnimationFrame(gameLoop);
}

function updatePhysics(dt, currentTime) {
    // 1. Acceleration & Speed Physics
    const throttle = keys['ArrowUp'] || keys['w'] || keys['W'];
    const brake = keys['ArrowDown'] || keys['s'] || keys['S'];
    const steerLeft = keys['ArrowLeft'] || keys['a'] || keys['A'];
    const steerRight = keys['ArrowRight'] || keys['d'] || keys['D'];
    const triggerNitro = keys[' ']; // spacebar

    // Max capacity multiplier for Nitro
    let activeMaxSpeed = playerMaxSpeed;
    let activeAccel = playerAccel;

    if (isNitroActive) {
        activeMaxSpeed = playerMaxSpeed * 1.35;
        activeAccel = playerAccel * 3.5;
        nitroMeter -= dt * 30; // burns nitro bar down
        cameraShake = Math.max(cameraShake, 6);
        
        if (nitroMeter <= 0) {
            isNitroActive = false;
            nitroMeter = 0;
            nitroCooldown = 1.0; // 1 second cooldown
        }
    } else {
        if (nitroCooldown > 0) nitroCooldown -= dt;
        
        if (triggerNitro && nitroMeter >= 25 && nitroCooldown <= 0) {
            isNitroActive = true;
            AUDIO.playNitroTrigger();
            spawnSpeedLines();
        }
    }

    // Engine Speed Calculation
    if (throttle) {
        playerSpeed += activeAccel * 300 * dt;
        if (playerSpeed > activeMaxSpeed) playerSpeed = activeMaxSpeed;
    } else if (brake) {
        playerSpeed -= 400 * dt; // strong braking
        if (playerSpeed < 0) playerSpeed = 0;
    } else {
        playerSpeed -= 50 * dt; // engine drag deceleration
        if (playerSpeed < 0) playerSpeed = 0;
    }

    roadSpeed = playerSpeed * 4.0; // sync road movement speed

    // Gear indicator calculation based on speed
    let gear = 1;
    if (playerSpeed > activeMaxSpeed * 0.8) gear = 5;
    else if (playerSpeed > activeMaxSpeed * 0.6) gear = 4;
    else if (playerSpeed > activeMaxSpeed * 0.4) gear = 3;
    else if (playerSpeed > activeMaxSpeed * 0.2) gear = 2;

    // Update synth audio engine
    AUDIO.updateEngineSound(playerSpeed, activeMaxSpeed, gear);

    // 2. Lateral Steering Movement (Physics + Drift Sparks)
    let steerDir = 0;
    if (steerLeft) steerDir = -1;
    if (steerRight) steerDir = 1;

    // Road drift speed is dependent on vehicle speed
    const steerSpeed = steerDir * playerHandling * 65 * dt * (0.2 + (playerSpeed / activeMaxSpeed) * 0.8);
    playerX += steerSpeed;

    // Hard Boundaries
    const roadLeftBorder = (CANVAS_WIDTH - ROAD_WIDTH) / 2;
    const roadRightBorder = roadLeftBorder + ROAD_WIDTH;
    const maxLateralOffset = 45; // allows slightly riding onto grass curbs

    if (playerX < roadLeftBorder - maxLateralOffset) {
        playerX = roadLeftBorder - maxLateralOffset;
        playerSpeed -= 150 * dt; // deceleration penalty on grass
        cameraShake = Math.max(cameraShake, 2);
        // Grass sparks
        if (playerSpeed > 20) spawnSparkParticles(playerX, playerY + playerHeight/2, '#00ff3c');
    }
    if (playerX > roadRightBorder + maxLateralOffset) {
        playerX = roadRightBorder + maxLateralOffset;
        playerSpeed -= 150 * dt;
        cameraShake = Math.max(cameraShake, 2);
        if (playerSpeed > 20) spawnSparkParticles(playerX, playerY + playerHeight/2, '#00ff3c');
    }

    // Spawn drift sparks if steering aggressively at speed
    if (steerDir !== 0 && playerSpeed > 60) {
        const sparkX = playerX + (steerDir * playerWidth / 2);
        const sparkY = playerY + playerHeight - 5;
        spawnSparkParticles(sparkX, sparkY, isNitroActive ? 'var(--neon-cyan)' : 'var(--neon-pink)');
    }

    // 3. Road curving logic (adds visual steering challenge)
    roadCurveProgress += dt;
    if (roadCurveProgress >= roadCurveTarget) {
        // Choose new direction
        roadCurveTarget = 2.0 + Math.random() * 4.0; // seconds before change
        roadCurveProgress = 0;
        roadCurveAngle = (Math.random() * 2 - 1) * 0.08; // curve intensity
    }
    // Shift road center over time to map curve curvature
    playerX -= roadCurveAngle * playerSpeed * 0.12 * dt * 10;

    // 4. Entity Scrolling & Spawning
    roadOffset += roadSpeed * dt;
    if (roadOffset >= 600) roadOffset = 0;

    // Spawn timing (frequency increases as game difficulty goes up with score)
    const currentScore = Math.floor(score);
    const difficultyFactor = Math.min(0.8, currentScore / 50000);
    const spawnDelay = 2000 - (difficultyFactor * 1200); // 2s down to 0.8s spawn gap

    if (currentTime - lastSpawnTime > spawnDelay) {
        spawnObstacleOrCollectible();
        lastSpawnTime = currentTime;
    }

    // Move AI Traffic Cars
    for (let i = aiCars.length - 1; i >= 0; i--) {
        const car = aiCars[i];
        
        // AI cars move relative to player road scroll speed
        // If player is idle (0 speed), AI moves downwards at base speed.
        // If player speeds up, AI recedes relative to the player.
        const aiSpeedY = car.speed - roadSpeed;
        car.y += aiSpeedY * dt;
        
        // Horizontal lane switching logic for erratic sports cars
        if (car.behavior === 'erratic') {
            car.laneTimer -= dt;
            if (car.laneTimer <= 0) {
                car.laneTimer = 1.0 + Math.random() * 2.0;
                // Switch lane randomly left/right
                const targetLanes = [0, 1, 2].filter(l => l !== car.currentLane);
                const nextLane = targetLanes[Math.floor(Math.random() * targetLanes.length)];
                car.targetX = (CANVAS_WIDTH - ROAD_WIDTH)/2 + (nextLane * LANE_WIDTH) + LANE_WIDTH/2;
                car.currentLane = nextLane;
            }
            // Smoothly steer towards target X
            car.x += (car.targetX - car.x) * 4.0 * dt;
        }

        // Collision Check (Bounding Box overlap)
        if (checkBoundingBoxCollision(playerX, playerY, playerWidth, playerHeight, car.x, car.y, car.width, car.height)) {
            handleCollision(car, i);
            continue;
        }

        // Near Miss Bonus Check
        if (playerSpeed > 50 && !car.passedNearMiss && Math.abs(car.y - playerY) < 40) {
            const dx = Math.abs(car.x - playerX);
            const nearMissThreshold = (playerWidth + car.width) / 2 + 18;
            if (dx < nearMissThreshold) {
                // Award Near Miss!
                car.passedNearMiss = true;
                score += 150;
                coinsEarnedThisRun += 5;
                AUDIO.playCoin();
                activeNearMisses.push({
                    x: playerX,
                    y: playerY - 30,
                    text: `NEAR MISS! +150 PTS`,
                    life: 0.8 // display for 0.8s
                });
            }
        }

        // Remove out-of-screen cars
        if (car.y > CANVAS_HEIGHT + 100 || car.y < -300) {
            aiCars.splice(i, 1);
        }
    }

    // Move Collectibles
    for (let i = collectibles.length - 1; i >= 0; i--) {
        const item = collectibles[i];
        item.y += (item.speed - roadSpeed) * dt;

        // Collision Check
        if (checkBoundingBoxCollision(playerX, playerY, playerWidth, playerHeight, item.x, item.y, item.width, item.height)) {
            handleCollectiblePickup(item);
            collectibles.splice(i, 1);
            continue;
        }

        if (item.y > CANVAS_HEIGHT + 100) {
            collectibles.splice(i, 1);
        }
    }

    // Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // decelerate particles slightly relative to road motion
        p.y += -roadSpeed * 0.1 * dt;
        p.alpha -= dt / p.life;
        if (p.alpha <= 0) {
            particles.splice(i, 1);
        }
    }

    // Scroll Speed Lines (Nitro Visualizer)
    if (isNitroActive) {
        for (let i = speedLines.length - 1; i >= 0; i--) {
            const line = speedLines[i];
            line.y += roadSpeed * 1.5 * dt;
            if (line.y > CANVAS_HEIGHT) {
                // reset line at top
                line.x = Math.random() * CANVAS_WIDTH;
                line.y = -50;
                line.length = 30 + Math.random() * 50;
            }
        }
    }

    // Update Near-miss floats
    for (let i = activeNearMisses.length - 1; i >= 0; i--) {
        const nm = activeNearMisses[i];
        nm.life -= dt;
        nm.y -= 30 * dt; // float upwards
        if (nm.life <= 0) {
            activeNearMisses.splice(i, 1);
        }
    }

    // 5. Score Progression
    if (playerSpeed > 10) {
        score += (playerSpeed / 10) * dt * 2.5; // faster speed = higher points!
    }

    // Camera shake decay
    if (cameraShake > 0) {
        cameraShake -= dt * 15;
        if (cameraShake < 0) cameraShake = 0;
    }

    // Update HUD values
    updateHUD();
}

function checkBoundingBoxCollision(ax, ay, aw, ah, bx, by, bw, bh) {
    // Collision boxes centered around center points (ax, ay) and (bx, by)
    return (
        ax - aw/2 < bx + bw/2 &&
        ax + aw/2 > bx - bw/2 &&
        ay - ah/2 < by + bh/2 &&
        ay + ah/2 > by - bh/2
    );
}

function handleCollision(car, index) {
    if (shieldActive) {
        // Absorbed collision
        shieldActive = false;
        cameraShake = 8;
        AUDIO.playCrash();
        spawnExplosionParticles(car.x, car.y, 'rgba(0, 255, 255, 0.8)', 20);
        aiCars.splice(index, 1); // remove AI car
    } else {
        // Take damage
        lives--;
        cameraShake = 22;
        AUDIO.playCrash();
        spawnExplosionParticles(playerX, playerY, 'rgba(255, 0, 127, 0.8)', 35);
        
        // Knock speed down
        playerSpeed = Math.floor(playerSpeed * 0.2);
        
        // Remove hit car
        aiCars.splice(index, 1);

        // Flash CRT red
        triggerCRTFlash();

        if (lives <= 0) {
            handleGameOver();
        } else {
            // Give temporary invulnerability shield or clear other cars to prevent instant double collision
            aiCars = aiCars.filter(c => Math.abs(c.y - playerY) > 200);
        }
    }
}

function triggerCRTFlash() {
    const vignette = document.querySelector('.glow-vignette');
    vignette.style.boxShadow = 'inset 0 0 100px rgba(255, 0, 127, 0.9)';
    vignette.style.backgroundColor = 'rgba(255, 0, 127, 0.15)';
    setTimeout(() => {
        vignette.style.boxShadow = 'inset 0 0 100px rgba(0,0,0,0.7)';
        vignette.style.backgroundColor = 'transparent';
    }, 180);
}

function handleCollectiblePickup(item) {
    if (item.type === 'coin') {
        coinsEarnedThisRun += 1;
        score += 50;
        AUDIO.playCoin();
        spawnExplosionParticles(item.x, item.y, 'var(--neon-yellow)', 8);
    } else if (item.type === 'nitro') {
        nitroMeter = Math.min(100, nitroMeter + 25);
        AUDIO.playPowerup();
        spawnExplosionParticles(item.x, item.y, 'var(--neon-cyan)', 12);
    } else if (item.type === 'shield') {
        shieldActive = true;
        AUDIO.playPowerup();
        spawnExplosionParticles(item.x, item.y, 'var(--neon-green)', 15);
    }
}

async function handleGameOver() {
    isGameRunning = false;
    AUDIO.stopEngine();
    
    // Stop sequence music and play single crash impact
    AUDIO.stopBGM();
    
    if (gameLoopId) cancelAnimationFrame(gameLoopId);

    // Save score to database
    try {
        const payload = await API.submitScore(Math.floor(score), coinsEarnedThisRun, activeCarId);
        
        // Render statistics onto game over screen
        document.getElementById('go-score').innerText = `${Math.floor(score).toLocaleString()} PTS`;
        document.getElementById('go-coins-earned').innerText = `+${coinsEarnedThisRun} ¢`;
        document.getElementById('go-coins-total').innerText = `${payload.total_coins} ¢`;
        document.getElementById('go-car-used').innerText = activeCarId.replace('_', ' ').toUpperCase();
        
        if (payload.is_new_high) {
            document.getElementById('go-new-record-row').style.display = 'contents';
        } else {
            document.getElementById('go-new-record-row').style.display = 'none';
        }

        showScreen('gameover-screen');
    } catch(err) {
        console.error('Failed to submit score: ', err);
        // Fallback for demo if api fails
        document.getElementById('go-score').innerText = `${Math.floor(score).toLocaleString()} PTS`;
        document.getElementById('go-coins-earned').innerText = `+${coinsEarnedThisRun} ¢`;
        document.getElementById('go-coins-total').innerText = 'ERROR';
        document.getElementById('go-car-used').innerText = activeCarId.replace('_', ' ').toUpperCase();
        document.getElementById('go-new-record-row').style.display = 'none';
        showScreen('gameover-screen');
    }
}

function updateHUD() {
    document.getElementById('hud-score').innerText = String(Math.floor(score)).padStart(6, '0');
    document.getElementById('hud-coins').innerText = String(coinsEarnedThisRun);
    document.getElementById('hud-speed').innerText = String(Math.floor(playerSpeed)).padStart(3, '0');
    
    // Gear indicator
    let gearText = 'G1';
    const maxS = isNitroActive ? playerMaxSpeed * 1.35 : playerMaxSpeed;
    if (playerSpeed > maxS * 0.8) gearText = 'G5';
    else if (playerSpeed > maxS * 0.6) gearText = 'G4';
    else if (playerSpeed > maxS * 0.4) gearText = 'G3';
    else if (playerSpeed > maxS * 0.2) gearText = 'G2';
    document.getElementById('hud-gear').innerText = gearText;

    // Nitro Meter
    document.getElementById('hud-nitro-fill').style.width = `${nitroMeter}%`;

    // Shield status
    const shieldLabel = document.getElementById('hud-shield').querySelector('.shield-status');
    if (shieldActive) {
        shieldLabel.innerText = 'ON';
        shieldLabel.className = 'shield-status on';
    } else {
        shieldLabel.innerText = 'OFF';
        shieldLabel.className = 'shield-status off';
    }

    // Lives count
    const livesGrid = document.getElementById('hud-lives');
    livesGrid.innerHTML = '';
    for (let i = 0; i < 3; i++) {
        const heart = document.createElement('span');
        heart.className = `heart ${i < lives ? 'active' : ''}`;
        heart.innerHTML = '&hearts;';
        livesGrid.appendChild(heart);
    }
}

// Spawning Logic
function spawnObstacleOrCollectible() {
    const lane = Math.floor(Math.random() * 3); // 0, 1, 2
    const roadLeft = (CANVAS_WIDTH - ROAD_WIDTH) / 2;
    const laneCenterX = roadLeft + (lane * LANE_WIDTH) + LANE_WIDTH / 2;
    
    // Choose what to spawn: 70% AI car, 30% Collectibles
    const roll = Math.random();
    if (roll < 0.70) {
        // Spawn AI Car
        // Pick dynamic behaviors: 80% straight cruisers, 20% erratic lane-switchers
        const isErratic = Math.random() < 0.20;
        
        // Pick random neon colors for traffic
        const aiColors = ['#ff8800', '#39ff14', '#9d00ff', '#ff00aa', '#ffff00'];
        const color = aiColors[Math.floor(Math.random() * aiColors.length)];

        // Base traffic speeds: 120 to 220
        const baseSpeed = 120 + Math.random() * 100;
        
        aiCars.push({
            x: laneCenterX,
            y: -100, // spawn above screen
            width: 34,
            height: 62,
            speed: baseSpeed, // static target speed
            color: color,
            behavior: isErratic ? 'erratic' : 'normal',
            currentLane: lane,
            targetX: laneCenterX,
            laneTimer: 1.0 + Math.random() * 2.0,
            passedNearMiss: false
        });
    } else {
        // Spawn collectible (60% coin, 25% nitro bottle, 15% shield)
        const typeRoll = Math.random();
        let type = 'coin';
        let color = 'var(--neon-yellow)';
        
        if (typeRoll > 0.60 && typeRoll <= 0.85) {
            type = 'nitro';
            color = 'var(--neon-cyan)';
        } else if (typeRoll > 0.85) {
            type = 'shield';
            color = 'var(--neon-green)';
        }

        collectibles.push({
            x: laneCenterX,
            y: -100,
            width: 25,
            height: 25,
            speed: 0, // static on road (moves at road scroll speed)
            type: type,
            color: color
        });
    }
}

// Particle System spawners
function spawnSparkParticles(x, y, color) {
    const count = particleQuality === 'high' ? 3 : 1;
    for (let i = 0; i < count; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() * 2 - 1) * 80,
            vy: (Math.random() * 2) * 50 - 20, // drift spark moves backwards
            size: 1.5 + Math.random() * 2.5,
            color: color,
            alpha: 1.0,
            life: 0.3 + Math.random() * 0.3
        });
    }
}

function spawnExplosionParticles(x, y, color, amount) {
    const count = particleQuality === 'high' ? amount : Math.floor(amount / 2);
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 120;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2 + Math.random() * 4,
            color: color,
            alpha: 1.0,
            life: 0.4 + Math.random() * 0.5
        });
    }
}

function spawnSpeedLines() {
    speedLines = [];
    const count = 25;
    for (let i = 0; i < count; i++) {
        speedLines.push({
            x: Math.random() * CANVAS_WIDTH,
            y: Math.random() * CANVAS_HEIGHT,
            length: 30 + Math.random() * 60,
            speedScale: 1.5 + Math.random() * 1.5
        });
    }
}

// --- RENDER GAME COMPONENT DRAWINGS ---

function drawGame(time) {
    // Save drawing context state for screen shake offsets
    ctx.save();
    if (cameraShake > 0) {
        const dx = (Math.random() * 2 - 1) * cameraShake;
        const dy = (Math.random() * 2 - 1) * cameraShake;
        ctx.translate(dx, dy);
    }

    // Clear Canvas
    ctx.fillStyle = '#06010c'; // rich deep space purple
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 1. Draw Synthwave Parallax Background (Stars, Sunset, Grid Skyline)
    drawParallaxBackground(time);

    // 2. Draw Road Bed & Borders
    drawRoad();

    // 3. Draw Collectibles
    drawCollectibles(time);

    // 4. Draw AI Traffic Cars
    drawAITraffic();

    // 5. Draw Player Car
    drawPlayerCar();

    // 6. Draw Speed lines (Nitro effects)
    if (isNitroActive) {
        drawSpeedLines();
    }

    // 7. Draw Active Particles
    drawParticles();

    // 8. Draw Near Miss floating strings
    drawNearMissFloatingText();

    ctx.restore();
}

function drawParallaxBackground(time) {
    const horizonY = 220; // dividing horizon line

    // Stars/Distant mountains parallax (moves slightly based on player steering)
    const steerOffset = (playerX - CANVAS_WIDTH/2) * 0.05;

    // Neon Sunset (Centered above horizon)
    const sunX = CANVAS_WIDTH / 2 - steerOffset;
    const sunY = horizonY - 15;
    const sunRadius = 70;

    // Draw glowing sunset gradient
    const sunGrad = ctx.createLinearGradient(sunX, sunY - sunRadius, sunX, sunY + sunRadius);
    sunGrad.addColorStop(0, '#ff00aa');
    sunGrad.addColorStop(0.5, '#ff5500');
    sunGrad.addColorStop(1, '#ffff00');

    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();

    // Draw horizontal Synthwave scanline cuts through the sun
    ctx.fillStyle = '#06010c';
    for (let sy = sunY - sunRadius; sy < sunY; sy += 8) {
        // Scanlines become thicker towards the bottom
        const thickness = 1.5 + ((sy - (sunY - sunRadius)) / sunRadius) * 3;
        ctx.fillRect(sunX - sunRadius - 10, sy, (sunRadius + 10) * 2, thickness);
    }

    // Distant low silhouette mountain ranges
    ctx.fillStyle = '#100522';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(150 - steerOffset * 1.5, horizonY - 25);
    ctx.lineTo(280 - steerOffset * 1.5, horizonY);
    ctx.lineTo(400 - steerOffset * 1.5, horizonY - 45);
    ctx.lineTo(580 - steerOffset * 1.5, horizonY);
    ctx.lineTo(700 - steerOffset * 1.5, horizonY - 20);
    ctx.lineTo(CANVAS_WIDTH, horizonY);
    ctx.closePath();
    ctx.fill();

    // Outlines on mountains
    ctx.strokeStyle = '#ff007f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(150 - steerOffset * 1.5, horizonY - 25);
    ctx.lineTo(280 - steerOffset * 1.5, horizonY);
    ctx.moveTo(280 - steerOffset * 1.5, horizonY);
    ctx.lineTo(400 - steerOffset * 1.5, horizonY - 45);
    ctx.lineTo(580 - steerOffset * 1.5, horizonY);
    ctx.moveTo(580 - steerOffset * 1.5, horizonY);
    ctx.lineTo(700 - steerOffset * 1.5, horizonY - 20);
    ctx.lineTo(CANVAS_WIDTH, horizonY);
    ctx.stroke();

    // Grid Horizon ground lines (3D grid perspective scrolling)
    ctx.strokeStyle = '#9d00ff';
    ctx.lineWidth = 1;
    
    // Vertical perspective lines
    const gridPoints = 24;
    const gridSpacing = CANVAS_WIDTH / gridPoints;
    for (let i = 0; i <= gridPoints; i++) {
        // Perspective converging line
        const startX = (i * gridSpacing - steerOffset * 2.5);
        ctx.beginPath();
        ctx.moveTo(CANVAS_WIDTH/2 + (startX - CANVAS_WIDTH/2) * 0.15, horizonY);
        ctx.lineTo(startX, CANVAS_HEIGHT);
        ctx.stroke();
    }

    // Scrolling horizontal lines
    // Scroll progress calculated from roadOffset
    const scrollFactor = (roadOffset * 0.8) % 40;
    ctx.strokeStyle = 'rgba(157, 0, 255, 0.45)';
    for (let gy = horizonY; gy < CANVAS_HEIGHT; gy += 25) {
        // Exponentially spaces lines out to simulate perspective depth
        const depthY = gy + scrollFactor * ((gy - horizonY) / (CANVAS_HEIGHT - horizonY));
        if (depthY <= CANVAS_HEIGHT) {
            ctx.beginPath();
            ctx.moveTo(0, depthY);
            ctx.lineTo(CANVAS_WIDTH, depthY);
            ctx.stroke();
        }
    }
}

function drawRoad() {
    const roadLeft = (CANVAS_WIDTH - ROAD_WIDTH) / 2;
    const roadRight = roadLeft + ROAD_WIDTH;

    // Curving road offsets
    // Use curve angle to slightly shift road coords
    const curveShift = roadCurveAngle * 65;

    // Draw asphalt bed
    ctx.fillStyle = '#110520';
    ctx.beginPath();
    ctx.moveTo(roadLeft + curveShift/3, 220); // converging point
    ctx.lineTo(roadRight + curveShift/3, 220);
    ctx.lineTo(roadRight, CANVAS_HEIGHT);
    ctx.lineTo(roadLeft, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Road Glowing Neon Green curbs
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 4;
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#39ff14';

    // Left border
    ctx.beginPath();
    ctx.moveTo(roadLeft + curveShift/3, 220);
    ctx.lineTo(roadLeft, CANVAS_HEIGHT);
    ctx.stroke();

    // Right border
    ctx.beginPath();
    ctx.moveTo(roadRight + curveShift/3, 220);
    ctx.lineTo(roadRight, CANVAS_HEIGHT);
    ctx.stroke();

    // Reset shadow
    ctx.shadowBlur = 0;

    // Lane dividing dashed lines (Cyan)
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.4)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([20, 30]); // dashed intervals
    ctx.lineDashOffset = -roadOffset; // scroll animation

    // Draw lane division 1 (between lane 0 and 1)
    const laneDiv1 = roadLeft + LANE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(laneDiv1 + curveShift/3, 220);
    ctx.lineTo(laneDiv1, CANVAS_HEIGHT);
    ctx.stroke();

    // Draw lane division 2 (between lane 1 and 2)
    const laneDiv2 = roadLeft + (LANE_WIDTH * 2);
    ctx.beginPath();
    ctx.moveTo(laneDiv2 + curveShift/3, 220);
    ctx.lineTo(laneDiv2, CANVAS_HEIGHT);
    ctx.stroke();

    ctx.setLineDash([]); // clear dash setting
}

function drawPlayerCar() {
    // Center player on playerX, playerY
    // Inject active vehicle colors
    const colors = {
        'neon_cruiser': 'rgb(0, 255, 255)',
        'cyber_drift': 'rgb(255, 0, 127)',
        'viper_synth': 'rgb(157, 0, 255)',
        'apex_interceptor': 'rgb(255, 255, 0)'
    };
    
    const color = colors[activeCarId] || 'white';
    
    // Draw vector chassis
    ctx.save();
    ctx.translate(playerX, playerY);

    // If steering active, tilt car slightly (micro rotation)
    let rotation = 0;
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) rotation = -0.04;
    if (keys['ArrowRight'] || keys['d'] || keys['D']) rotation = 0.04;
    ctx.rotate(rotation);

    // Draw Wheels (Dark gray capsules)
    ctx.fillStyle = '#1c1c1c';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    
    const wWidth = 8;
    const wHeight = 16;
    // Top-left, Top-right, Bottom-left, Bottom-right
    const wheels = [
        [-playerWidth/2 - wWidth/2 + 2, -playerHeight/3],
        [playerWidth/2 - wWidth/2 - 2, -playerHeight/3],
        [-playerWidth/2 - wWidth/2 + 2, playerHeight/3 - 5],
        [playerWidth/2 - wWidth/2 - 2, playerHeight/3 - 5]
    ];
    
    wheels.forEach(([wx, wy]) => {
        ctx.fillRect(wx, wy, wWidth, wHeight);
        ctx.strokeRect(wx, wy, wWidth, wHeight);
    });

    // Rear Spoiler (Elevated block)
    ctx.fillStyle = '#06010c';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-playerWidth/2 - 4, playerHeight/2 - 1);
    ctx.lineTo(playerWidth/2 + 4, playerHeight/2 - 1);
    ctx.lineTo(playerWidth/2 + 2, playerHeight/2 + 5);
    ctx.lineTo(-playerWidth/2 - 2, playerHeight/2 + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main Car Body (layered polygon)
    ctx.fillStyle = '#0f051b';
    ctx.beginPath();
    ctx.moveTo(-playerWidth/2, playerHeight/2);
    ctx.lineTo(-playerWidth/2, -playerHeight/8);
    ctx.lineTo(-playerWidth/3, -playerHeight/2);
    ctx.lineTo(playerWidth/3, -playerHeight/2);
    ctx.lineTo(playerWidth/2, -playerHeight/8);
    ctx.lineTo(playerWidth/2, playerHeight/2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dual neon racing stripes down center
    ctx.fillStyle = color;
    ctx.fillRect(-3, -playerHeight/2 + 2, 2, playerHeight - 6);
    ctx.fillRect(1, -playerHeight/2 + 2, 2, playerHeight - 6);

    // Windshield (cyan reflective polygon)
    ctx.fillStyle = 'rgba(0, 255, 255, 0.45)';
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-playerWidth/3.2, -playerHeight/8);
    ctx.lineTo(-playerWidth/4.5, -playerHeight/3.2);
    ctx.lineTo(playerWidth/4.5, -playerHeight/3.2);
    ctx.lineTo(playerWidth/3.2, -playerHeight/8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Headlights (Cyan glowing triangles at top)
    ctx.fillStyle = '#00ffff';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#00ffff';
    ctx.beginPath();
    ctx.moveTo(-playerWidth/2 + 2, -playerHeight/2 + 1);
    ctx.lineTo(-playerWidth/3, -playerHeight/2 + 5);
    ctx.lineTo(-playerWidth/2 + 4, -playerHeight/2 + 5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(playerWidth/2 - 2, -playerHeight/2 + 1);
    ctx.lineTo(playerWidth/3, -playerHeight/2 + 5);
    ctx.lineTo(playerWidth/2 - 4, -playerHeight/2 + 5);
    ctx.closePath();
    ctx.fill();

    // Taillights (Red neon rectangles at rear)
    ctx.fillStyle = '#ff003c';
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#ff003c';
    ctx.fillRect(-playerWidth/2 + 3, playerHeight/2 - 3, 5, 2);
    ctx.fillRect(playerWidth/2 - 8, playerHeight/2 - 3, 5, 2);
    
    // Clear shadow blur
    ctx.shadowBlur = 0;

    // Draw active exhaust flames if using Nitro
    if (isNitroActive) {
        ctx.fillStyle = '#00ffff';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#00ffff';
        const flameLen = 20 + Math.random() * 20;
        ctx.beginPath();
        ctx.moveTo(-4, playerHeight/2 + 3);
        ctx.lineTo(0, playerHeight/2 + 3 + flameLen);
        ctx.lineTo(4, playerHeight/2 + 3);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    ctx.restore();

    // Draw Glowing Sphere shield bubble around the car if active
    if (shieldActive) {
        ctx.save();
        ctx.translate(playerX, playerY);
        ctx.strokeStyle = '#39ff14';
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#39ff14';
        
        // draw outer boundary bubble
        ctx.beginPath();
        ctx.arc(0, 0, playerHeight * 0.7, 0, Math.PI * 2);
        ctx.stroke();

        // draw light glowing overlay
        ctx.fillStyle = 'rgba(57, 255, 20, 0.06)';
        ctx.fill();
        ctx.restore();
    }
}

function drawAITraffic() {
    aiCars.forEach(car => {
        ctx.save();
        ctx.translate(car.x, car.y);

        // Wheels
        ctx.fillStyle = '#1c1c1c';
        ctx.fillRect(-car.width/2 - 2, -car.height/3, 5, 12);
        ctx.fillRect(car.width/2 - 3, -car.height/3, 5, 12);
        ctx.fillRect(-car.width/2 - 2, car.height/3 - 6, 5, 12);
        ctx.fillRect(car.width/2 - 3, car.height/3 - 6, 5, 12);

        // Spoiler
        ctx.fillStyle = '#111';
        ctx.strokeStyle = car.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(-car.width/2 - 2, car.height/2 - 2, car.width + 4, 3);

        // Body
        ctx.fillStyle = '#1a102b';
        ctx.strokeStyle = car.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-car.width/2, car.height/2);
        ctx.lineTo(-car.width/2, -car.height/6);
        ctx.lineTo(-car.width/3, -car.height/2);
        ctx.lineTo(car.width/3, -car.height/2);
        ctx.lineTo(car.width/2, -car.height/6);
        ctx.lineTo(car.width/2, car.height/2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Windshield (cyan/white glass)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-car.width/3.5, -car.height/8);
        ctx.lineTo(-car.width/4.5, -car.height/3.2);
        ctx.lineTo(car.width/4.5, -car.height/3.2);
        ctx.lineTo(car.width/3.5, -car.height/8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Headlights
        ctx.fillStyle = '#ffea00';
        ctx.fillRect(-car.width/2 + 2, -car.height/2, 4, 3);
        ctx.fillRect(car.width/2 - 6, -car.height/2, 4, 3);

        // Taillights
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(-car.width/2 + 2, car.height/2 - 2, 4, 2);
        ctx.fillRect(car.width/2 - 6, car.height/2 - 2, 4, 2);

        // Behavior text overlay for erratic cars if needed for debugging
        if (car.behavior === 'erratic' && particleQuality === 'high') {
            // Draw a subtle red pulse particle trailing the sports car
            ctx.fillStyle = 'rgba(255, 0, 0, 0.15)';
            ctx.beginPath();
            ctx.arc(0, car.height/2 + 10, 6, 0, Math.PI*2);
            ctx.fill();
        }

        ctx.restore();
    });
}

function drawCollectibles(time) {
    collectibles.forEach(item => {
        ctx.save();
        ctx.translate(item.x, item.y);

        if (item.type === 'coin') {
            // Spinning Coin: Scale width based on Sine of time
            const scaleX = Math.abs(Math.sin(time * 0.006));
            ctx.scale(scaleX, 1.0);

            // Draw coin body
            ctx.fillStyle = '#ffd700'; // Gold
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#ffd700';

            ctx.beginPath();
            ctx.arc(0, 0, item.width/2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Inner design (¢ symbol or retro mark)
            ctx.fillStyle = '#b8860b';
            ctx.font = 'bold 12px Orbitron';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('¢', 0, 0);
        } else if (item.type === 'nitro') {
            // Floating nitro bottle (Cyan capsule)
            const floatY = Math.sin(time * 0.01) * 3;
            ctx.translate(0, floatY);

            ctx.strokeStyle = '#00ffff';
            ctx.lineWidth = 2;
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#00ffff';

            // Capsule container
            ctx.fillStyle = '#06010c';
            ctx.fillRect(-item.width/2, -item.height/2, item.width, item.height);
            ctx.strokeRect(-item.width/2, -item.height/2, item.width, item.height);

            // Liquid fill
            ctx.fillStyle = 'rgba(0, 255, 255, 0.6)';
            ctx.fillRect(-item.width/2 + 2, 0, item.width - 4, item.height/2 - 2);

            // Cap
            ctx.fillStyle = '#fff';
            ctx.fillRect(-item.width/4, -item.height/2 - 3, item.width/2, 3);
        } else if (item.type === 'shield') {
            // Shield bubble pickup (Glowing Green orb)
            const pulse = 1 + Math.sin(time * 0.008) * 0.15;
            ctx.scale(pulse, pulse);

            ctx.strokeStyle = '#39ff14';
            ctx.lineWidth = 2;
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#39ff14';

            ctx.fillStyle = 'rgba(57, 255, 20, 0.2)';
            ctx.beginPath();
            ctx.arc(0, 0, item.width/2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Inner cross/mark
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-5, 0); ctx.lineTo(5, 0);
            ctx.moveTo(0, -5); ctx.lineTo(0, 5);
            ctx.stroke();
        }

        ctx.restore();
        ctx.shadowBlur = 0; // reset shadow
    });
}

function drawSpeedLines() {
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    speedLines.forEach(line => {
        ctx.beginPath();
        ctx.moveTo(line.x, line.y);
        ctx.lineTo(line.x, line.y + line.length);
        ctx.stroke();
    });
}

function drawParticles() {
    particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1.0; // reset transparency
}

function drawNearMissFloatingText() {
    ctx.font = 'bold 10px "Press Start 2P"';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00ffff';
    ctx.shadowBlur = 6;
    ctx.shadowColor = '#00ffff';

    activeNearMisses.forEach(nm => {
        ctx.fillText(nm.text, nm.x, nm.y);
    });

    ctx.shadowBlur = 0;
}
