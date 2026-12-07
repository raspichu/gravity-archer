class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.updateDimensions();

        this.started = false;

        // Global Persistence
        this.bestScore = 0;
        this.bestScoreSeed = null;
        this.bestScorePath = [];

        // Per-level State
        this.showRecordPath = false;
        this.planets = [];
        this.stars = [];
        this.currentSeed = null;
        this.playerPos = new Vector(0, 0);
        this.targetPos = new Vector(0, 0);
        this.arrow = { active: false, pos: new Vector(0, 0), vel: new Vector(0, 0), angle: 0, stuck: false };
        this.deadArrows = [];
        this.lastPath = [];
        this.currentPath = [];

        this.isAiming = false;
        this.dragStart = new Vector(0, 0);
        this.dragCurrent = new Vector(0, 0);
        this.currentScore = 0;
        this.fireStartTime = 0;

        this.isAutoSolving = false;
        this.solverData = {
            currentAngleStep: 0,
            currentPowerStep: 1,
            attemptsPerFrame: 5, // Cuántas líneas probar por cada frame (ajusta para velocidad)
            bestLaunch: null,
            minDist: Infinity
        };

        this.camera = {
            x: 0,
            y: 0,
            zoom: 5,
            isDragging: false,
            lastMouseX: 0,
            lastMouseY: 0,

            // Animations
            targetZoom: 1,
            isAnimating: false,
            animationDelay: 60,
            lerpSpeed: 0.05,
            friction: 0.7,
            accel: 0.02
        };

        this.generateStars();
        this.bindEvents();
        const urlParams = new URLSearchParams(window.location.search);
        const seedFromUrl = urlParams.get('seed');
        setTimeout(() => this.initLevel(seedFromUrl), 100);
        this.loop();
    }



    updateDimensions() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    generateStars() {
        this.stars = [];
        for (let i = 0; i < 150; i++) this.stars.push({ x: Math.random() * this.width, y: Math.random() * this.height, size: Math.random() * 2 + 0.5, alpha: Math.random() * 0.8 + 0.2 });
    }

    bindEvents() {
        window.addEventListener('resize', () => { this.updateDimensions(); this.generateStars(); });

        window.addEventListener('wheel', (e) => {
            if (e.target === this.canvas) {
                e.preventDefault();
                this.camera.zoom *= (e.deltaY < 0 ? 1.1 : 0.9);
                this.camera.zoom = Math.max(0.1, Math.min(this.camera.zoom, 5));
            }
        }, { passive: false });

        window.addEventListener('contextmenu', e => e.preventDefault());

        let lastTouchDistance = 0;
        let lastValidMoveTime = 0;

        const start = (x, y, button, isTouch, touches) => {
            if (this.isAutoSolving) return;
            if (isTouch && touches.length >= 2) {
                this.isAiming = false;
                this.camera.isDragging = true;
                this.camera.lastMouseX = (touches[0].clientX + touches[1].clientX) / 2;
                this.camera.lastMouseY = (touches[0].clientY + touches[1].clientY) / 2;
                lastTouchDistance = Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
                return;
            }

            if (!isTouch && button === 1) {
                this.camera.isDragging = true;
                this.camera.lastMouseX = x;
                this.camera.lastMouseY = y;
                return;
            }

            if (this.arrow.active) return;
            if ((isTouch && touches.length === 1) || (!isTouch && button === 0)) {
                this.isAiming = true;
                const world = this.screenToWorld(x, y);
                // Click position
                // this.dragStart = new Vector(world.x, world.y);
                // Player position
                this.dragStart = new Vector(this.playerPos.x, this.playerPos.y);
                this.dragCurrent = this.dragStart.copy();
            }
        };

        const move = (x, y, isTouch, touches) => {
            if (this.isAutoSolving) return;
            if (isTouch && touches.length >= 2) {
                this.isAiming = false;
                const currentDist = Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
                const centerX = (touches[0].clientX + touches[1].clientX) / 2;
                const centerY = (touches[0].clientY + touches[1].clientY) / 2;

                if (lastTouchDistance > 0) {
                    const zoomFactor = currentDist / lastTouchDistance;
                    this.camera.zoom = Math.max(0.1, Math.min(this.camera.zoom * zoomFactor, 5));
                }
                lastTouchDistance = currentDist;

                const dx = (centerX - this.camera.lastMouseX) / this.camera.zoom;
                const dy = (centerY - this.camera.lastMouseY) / this.camera.zoom;
                this.camera.x += dx;
                this.camera.y += dy;
                this.camera.lastMouseX = centerX;
                this.camera.lastMouseY = centerY;
                return;
            }

            if (this.camera.isDragging && !isTouch) {
                const dx = (x - this.camera.lastMouseX) / this.camera.zoom;
                const dy = (y - this.camera.lastMouseY) / this.camera.zoom;
                this.camera.x += dx;
                this.camera.y += dy;
                this.camera.lastMouseX = x;
                this.camera.lastMouseY = y;
            }

            if (this.isAiming) {
                const now = Date.now();
                const world = this.screenToWorld(x, y);

                this.dragCurrent = new Vector(world.x, world.y);
                lastValidMoveTime = now;
            }
        };

        const end = (isTouch, touches) => {
            if (!isTouch || (isTouch && touches.length < 2)) {
                this.camera.isDragging = false;
                lastTouchDistance = 0;
            }

            if (this.isAiming) {
                this.fireArrow();
                this.isAiming = false;
            }
        };

        // Listeners Escritorio
        this.canvas.addEventListener('mousedown', e => start(e.clientX, e.clientY, e.button, false));
        window.addEventListener('mousemove', e => move(e.clientX, e.clientY, false));
        window.addEventListener('mouseup', e => end(false));

        // Listeners Móvil
        this.canvas.addEventListener('touchstart', e => {
            e.preventDefault();
            const t = e.touches;
            if (t.length > 0) start(t[0].clientX, t[0].clientY, 0, true, t);
        }, { passive: false });

        this.canvas.addEventListener('touchmove', e => {
            e.preventDefault();
            const t = e.touches;
            if (t.length > 0) move(t[0].clientX, t[0].clientY, true, t);
        }, { passive: false });

        this.canvas.addEventListener('touchend', e => {
            // No pasamos coordenadas aquí, confiamos en el dragCurrent del último move válido
            end(true, e.touches);
        });
    }
    screenToWorld(screenX, screenY) {
        const worldX = (screenX - this.width / 2) / this.camera.zoom + this.width / 2 - this.camera.x;
        const worldY = (screenY - this.height / 2) / this.camera.zoom + this.height / 2 - this.camera.y;
        return { x: worldX, y: worldY };
    }

    initLevel(customSeed = null) {


        // 1. Logic to extract or generate the seed
        if (customSeed && customSeed.includes('-')) {
            this.currentSeed = customSeed;
        } else {
            let countToUse;
            if (CONFIG.planetCountMin > CONFIG.planetCountMax) {
                countToUse = CONFIG.planetCountMin;
            } else {
                countToUse = Math.floor(Math.random() * (CONFIG.planetCountMax - CONFIG.planetCountMin + 1)) + CONFIG.planetCountMin;
            }
            const rawSeed = customSeed || Math.random().toString(36).substring(7);
            this.currentSeed = `${countToUse}-${rawSeed}`;
        }

        console.log("Initing level with seed:", this.currentSeed);


        const rng = createRandom(this.currentSeed);
        const count = parseInt(this.currentSeed.split('-')[0]);

        // Standard world size for consistent generation and camera adjustment
        const worldW = 2000;
        const worldH = 2000;

        this.planets = [];
        this.arrow.active = false;
        this.arrow.stuck = false;
        this.deadArrows = [];
        this.lastPath = [];
        this.currentPath = [];
        this.showRecordPath = false;

        document.getElementById('message').style.display = 'none';
        this.updateUI();

        // Player Planet Setup
        const rStart = rng() * 30 + 30, pAngle = rng() * Math.PI * 2, dCenter = rStart + 15;
        const pX = (worldW / 2) - Math.cos(pAngle) * dCenter, pY = (worldH / 2) - Math.sin(pAngle) * dCenter;
        const startPlanet = new Planet(pX, pY, rStart, rng);
        startPlanet.initialize();
        this.planets.push(startPlanet);
        this.playerPos = new Vector(startPlanet.pos.x + Math.cos(pAngle) * dCenter, startPlanet.pos.y + Math.sin(pAngle) * dCenter);

        // 3. Adaptive Spacing Logic
        const baseSpacing = 160;
        const spacing = Math.max(40, baseSpacing - (count * 10));

        const isFirstSun = rng() < 0.75; // 75% chance

        for (let i = 0; i < count - 1; i++) {
            for (let j = 0; j < 200; j++) {
                const isSun = (isFirstSun && i == 0) || (rng() < 0.05); // First planet has higher chance to be sun

                const r = rng() * 30 + 25 * (isSun ? 5 : 1);
                const x = rng() * (worldW - 200) + 100;
                const y = rng() * (worldH - 200) + 100;
                const newPos = new Vector(x, y);


                const isTooClose = this.planets.some(p => {
                    const distance = newPos.dist(p.pos);
                    const minDistance = p.radius + r + spacing;
                    if (p.isSun || isSun) {
                        // If the planet is a sun, we want to ensure other planets are far enough away
                        return distance < minDistance * 2; // Suns require double spacing
                    }
                    return distance < minDistance;
                });

                if (!isTooClose) {
                    // 5% change of being a sun
                    const planet = new Planet(x, y, r, rng, isSun);
                    planet.initialize();
                    this.planets.push(planet);
                    break;
                }
            }
        }

        /**
         * TARGET SETUP (Robust & Random)
         */
        if (this.planets.length === 1) {
            const tPlanet = this.planets[0];
            const angleToPlayer = Math.atan2(this.playerPos.y - tPlanet.pos.y, this.playerPos.x - tPlanet.pos.x);
            const tAngle = angleToPlayer + Math.PI + (rng() * 0.5 - 0.25);
            const tDist = tPlanet.radius + 15;
            this.targetPos = new Vector(tPlanet.pos.x + Math.cos(tAngle) * tDist, tPlanet.pos.y + Math.sin(tAngle) * tDist);
        } else {
            const randomIndex = Math.floor(rng() * (this.planets.length - 1)) + 1;
            const tPlanet = this.planets[randomIndex];
            const tAngle = rng() * Math.PI * 2;
            const tDist = tPlanet.radius + 15;
            this.targetPos = new Vector(tPlanet.pos.x + Math.cos(tAngle) * tDist, tPlanet.pos.y + Math.sin(tAngle) * tDist);
        }

        this.autoAdjustCamera();
        this.started = true;

        const url = new URL(window.location);
        url.searchParams.set('seed', this.currentSeed);
        window.history.pushState({}, '', url);
    }

    resetLevel() {
        this.initLevel();
    }

    stopCurrentArrow() {
        if (this.arrow.active) {
            this.archiveArrow(true);
        }
    }


    autoAdjustCamera() {
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        // Include planets, target, and PLAYER in the box to ensure everything is visible
        const elements = [
            ...this.planets.map(p => ({ x: p.pos.x, y: p.pos.y, r: p.radius })),
            { x: this.targetPos.x, y: this.targetPos.y, r: 15 },
            { x: this.playerPos.x, y: this.playerPos.y, r: 10 }
        ];

        elements.forEach(p => {
            if (p.x - p.r < minX) minX = p.x - p.r;
            if (p.x + p.r > maxX) maxX = p.x + p.r;
            if (p.y - p.r < minY) minY = p.y - p.r;
            if (p.y + p.r > maxY) maxY = p.y + p.r;
        });

        const systemWidth = maxX - minX;
        const systemHeight = maxY - minY;
        const centerX = minX + systemWidth / 2;
        const centerY = minY + systemHeight / 2;

        const padding = 200;
        const zoomX = this.width / (systemWidth + padding);
        const zoomY = this.height / (systemHeight + padding);

        // --- CALCULATE TARGETS ---
        const finalZoom = Math.min(zoomX, zoomY, 1.0);
        const finalX = (this.width / 2) - centerX;
        const finalY = (this.height / 2) - centerY;

        this.camera.targetZoom = finalZoom;
        this.camera.targetX = finalX;
        this.camera.targetY = finalY;

        // --- ANIMATION LOGIC ---
        if (!this.started) {
            // FIRST TIME: Setup animation starting from player
            this.camera.velX = 0;
            this.camera.velY = 0;
            this.camera.velZoom = 0;
            this.camera.zoom = 5;
            this.camera.x = (this.width / 2) - this.playerPos.x;
            this.camera.y = (this.height / 2) - this.playerPos.y;

            this.camera.animationDelay = 40; // Your half-second delay
            this.camera.isAnimating = true;
            this.started = true; // Mark as started for next time
        } else {
            // RESTART: Instant snap to the new system center/zoom
            this.camera.isAnimating = false; // Stop any current movement
            this.camera.zoom = finalZoom;
            this.camera.x = finalX;
            this.camera.y = finalY;
        }
    }

    updateUI() {
        document.getElementById('score-display').innerText = Math.floor(this.bestScore);
        const live = document.getElementById('live-stats'), dist = document.getElementById('current-dist');
        if (this.arrow.active) { live.style.opacity = 1; dist.innerText = Math.floor(this.currentScore); }
        else live.style.opacity = 0;

        // Manage Eye Icon visibility: only show if the record belongs to the current map
        const eye = document.getElementById('record-eye');
        if (this.currentSeed === this.bestScoreSeed && this.bestScore > 0) {
            eye.style.display = 'inline-block';

            // Iconos SVG de estilo "Lucide" o "Feather"
            const visibleIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#00ffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
            const hiddenIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

            eye.innerHTML = this.showRecordPath ? visibleIcon : hiddenIcon;
        } else {
            eye.style.display = 'none'; // Aseguramos que se oculte si no hay récord o es otra semilla
        }

        // Keep the seed input field in sync with the current level seed
        const seedInput = document.getElementById('seed-input');
        // We only update the value if the user is not currently typing in it
        if (seedInput && document.activeElement !== seedInput) {
            seedInput.value = this.currentSeed;
        }

        const stopBtn = document.getElementById('stop-btn');
        if (stopBtn) {
            const isActive = this.arrow.active;
            stopBtn.disabled = !isActive;

            stopBtn.style.opacity = isActive ? "1" : "0.3";
            stopBtn.style.filter = isActive ? "grayscale(0)" : "grayscale(1)";
            stopBtn.style.cursor = isActive ? "pointer" : "not-allowed";

            stopBtn.style.backgroundColor = isActive ? "#772222" : "#333";
        }
    }

    toggleRecordPath() {
        this.showRecordPath = !this.showRecordPath;
        this.updateUI();
    }

    fireArrow() {
        const drag = this.dragStart.sub(this.dragCurrent);
        const power = Math.min(drag.mag() * 0.15, CONFIG.maxPower);
        if (power < 2) return;
        this.currentPath = [];
        this.arrow.active = true;
        this.arrow.stuck = false;
        this.arrow.pos = this.playerPos.copy();
        this.arrow.vel = drag.normalize().mult(power);
        this.arrow.angle = Math.atan2(this.arrow.vel.y, this.arrow.vel.x);
        this.fireStartTime = Date.now();
    }

    archiveArrow(stuck) {
        this.arrow.active = false;
        if (this.currentPath.length > 2) this.lastPath = [...this.currentPath];
        if (stuck) {
            this.deadArrows.push({ pos: this.arrow.pos.copy(), angle: this.arrow.angle });
            if (this.deadArrows.length > CONFIG.maxDeadArrows) this.deadArrows.shift();
        }
        this.updateUI();
    }

    calculateGravity(pos) {
        let acc = new Vector(0, 0);
        for (let p of this.planets) {
            const dVec = p.pos.sub(pos), d = Math.max(dVec.mag(), p.radius);
            acc = acc.add(dVec.normalize().mult((CONFIG.gravityConstant * p.mass) / (d * d)));
        }
        return acc;
    }

    async tryToSolve() {
        return this.bruteSolve(false);
    }

    async bruteGetMaxPoints() {
        return this.bruteSolve(true);
    }

    async bruteSolve(maximizeScore) {
        if (this.isAutoSolving || this.arrow.active) return;

        this.isAutoSolving = true;
        this.isAiming = true;
        this.dragStart = this.playerPos.copy();

        const angleSteps = 1440;
        const powerSteps = 40;
        const minPowerStep = 2; // fireArrow ignores powers below 2
        const maxSimTime = 5000;

        let bestLaunch = null;
        let minDistance = Infinity;
        let bestScoredLaunch = null;

        const sleep = () => new Promise(res => requestAnimationFrame(res));

        // Search from maximum force down to minimum force. Auto-Solve therefore
        // keeps the first valid hit at the highest available force.
        for (let p = powerSteps; p >= minPowerStep; p--) {
            const power = (p / powerSteps) * CONFIG.maxPower;

            for (let a = 0; a < angleSteps; a++) {
                const angle = (a / angleSteps) * Math.PI * 2;

                const dragMag = power / 0.15;
                this.dragCurrent = new Vector(
                    this.dragStart.x - Math.cos(angle) * dragMag,
                    this.dragStart.y - Math.sin(angle) * dragMag
                );

                const result = this.simulateLaunch(angle, power, maxSimTime);

                if (result.minDistance < minDistance) {
                    minDistance = result.minDistance;
                    bestLaunch = { angle, power };
                }

                if (result.hitTarget && (!bestScoredLaunch || result.steps > bestScoredLaunch.steps)) {
                    bestScoredLaunch = { angle, power, steps: result.steps };
                }

                if (result.hitTarget && !maximizeScore) {
                    await new Promise(res => setTimeout(res, 1000));
                    await this.executeAutoFire(angle, power);
                    return;
                }

                if (a % 30 === 0) await sleep();
            }
        }

        this.isAiming = false;

        if (maximizeScore && bestScoredLaunch) {
            const estimatedScore = Math.floor(bestScoredLaunch.steps * (1000 / 60 / 10));
            this.showMessage(`MAX POINTS: ${estimatedScore}`, "#ff66ff");
            await this.executeAutoFire(bestScoredLaunch.angle, bestScoredLaunch.power);
            return;
        }

        this.isAutoSolving = false;
        if (bestLaunch) {
            await this.executeAutoFire(bestLaunch.angle, bestLaunch.power);
        }
        this.showMessage("NO SOLUTION FOUND", "#ff4444");
    }

    simulateLaunch(angle, power, maxSimTime) {
        const launchVelocity = new Vector(Math.cos(angle), Math.sin(angle)).mult(power);
        let simP = this.playerPos.copy();
        let simV = launchVelocity;
        let minDistance = Infinity;

        for (let i = 0; i < maxSimTime; i++) {
            simV = simV.add(this.calculateGravity(simP).mult(CONFIG.timeStep));
            simP = simP.add(simV.mult(CONFIG.timeStep));

            const distance = simP.dist(this.targetPos);
            minDistance = Math.min(minDistance, distance);

            if (distance < 25) {
                return { hitTarget: true, steps: i + 1, minDistance };
            }
            if (this.planets.some(p => simP.dist(p.pos) < p.radius)) {
                return { hitTarget: false, steps: i + 1, minDistance };
            }
        }

        return { hitTarget: false, steps: maxSimTime, minDistance };
    }

    async executeAutoFire(angle, power) {
        this.isAiming = true;

        const dragMag = power / 0.15;
        const dragVec = new Vector(Math.cos(angle) * dragMag, Math.sin(angle) * dragMag);

        this.dragCurrent = this.dragStart.sub(dragVec);

        await new Promise(res => setTimeout(res, 1000));
        this.fireArrow();
        this.isAiming = false;
        this.isAutoSolving = false;
    }

    update() {
        if (this.camera.isAnimating) {
            this.animateCamera();
        }

        if (!this.arrow.active) return;
        const acc = this.calculateGravity(this.arrow.pos);
        this.arrow.vel = this.arrow.vel.add(acc.mult(CONFIG.timeStep));
        this.arrow.pos = this.arrow.pos.add(this.arrow.vel.mult(CONFIG.timeStep));
        this.arrow.angle = Math.atan2(this.arrow.vel.y, this.arrow.vel.x);
        this.currentPath.push(this.arrow.pos.copy());
        this.currentScore = (Date.now() - this.fireStartTime) / 10;
        this.updateUI();

        const limit = 5000;

        // Target Hit
        if (this.arrow.pos.dist(this.targetPos) < 25) {
            this.archiveArrow(true);
            const scoreMsg = this.bestScore && this.currentScore > this.bestScore ? "NEW RECORD!" : "HIT!";
            this.showMessage(scoreMsg, "#44ff44");

            if (this.currentScore > this.bestScore) {
                this.bestScore = this.currentScore;
                this.bestScoreSeed = this.currentSeed;
                this.bestScorePath = [...this.currentPath];
            }
            this.updateUI();
            return;
        }

        // Deep Space
        if (Math.abs(this.arrow.pos.x - 1000) > limit || Math.abs(this.arrow.pos.y - 1000) > limit) {
            this.archiveArrow(false);
            this.showMessage("LOST IN DARKNESS", "#aaa");
        }

        // Planet hit
        if (this.planets.some(p => this.arrow.pos.dist(p.pos) < p.radius)) {
            this.archiveArrow(true);
            return;
        }
    }

    animateCamera() {
        if (this.camera.animationDelay > 0) {
            this.camera.animationDelay--;
            return;
        }

        // 1. Calculate direction to target
        const dx = this.camera.targetX - this.camera.x;
        const dy = this.camera.targetY - this.camera.y;
        const dz = this.camera.targetZoom - this.camera.zoom;

        // 2. Apply acceleration based on distance
        this.camera.velX += dx * this.camera.accel;
        this.camera.velY += dy * this.camera.accel;
        this.camera.velZoom += dz * this.camera.accel;

        // 3. Apply friction (so it doesn't vibrate or orbit the target)
        this.camera.velX *= this.camera.friction;
        this.camera.velY *= this.camera.friction;
        this.camera.velZoom *= this.camera.friction;

        // 4. Update positions
        this.camera.x += this.camera.velX;
        this.camera.y += this.camera.velY;
        this.camera.zoom += this.camera.velZoom;

        // 5. Check if it has effectively arrived
        const totalDist = Math.hypot(dx, dy);
        if (totalDist < 0.5 && Math.abs(dz) < 0.005) {
            this.camera.x = this.camera.targetX;
            this.camera.y = this.camera.targetY;
            this.camera.zoom = this.camera.targetZoom;
            this.camera.isAnimating = false;
        }
    }

    showMessage(t, c) {
        const m = document.getElementById('message');

        // Clear previous classes
        m.className = '';

        // Assign text and color
        m.innerText = t;
        m.style.color = c;

        // Add specific style class based on the message content
        if (t.includes("HIT")) {
            m.classList.add('hit-text');
        } else {
            m.classList.add('lost-text');
        }

        // Show with animation
        m.style.display = 'block';

        // Smooth fade out before hiding
        setTimeout(() => {
            m.style.opacity = '0';
            setTimeout(() => {
                m.style.display = 'none';
                m.style.opacity = '1';
            }, 300);
        }, 1500); // Increased time slightly to appreciate the text
    }

    draw() {
        // 1. BACKGROUND (Not affected by the camera so it appears infinite)
        this.ctx.fillStyle = '#0b0b1a';
        this.ctx.fillRect(0, 0, this.width, this.height);
        this.ctx.fillStyle = 'white';
        this.stars.forEach(s => {
            this.ctx.globalAlpha = s.alpha;
            this.ctx.fillRect(s.x, s.y, s.size, s.size);
        });
        this.ctx.globalAlpha = 1.0;

        this.ctx.save();

        // We apply Zoom and Movement
        // Center the zoom in the middle of the screen
        this.ctx.translate(this.width / 2, this.height / 2);
        this.ctx.scale(this.camera.zoom, this.camera.zoom);
        this.ctx.translate(-this.width / 2 + this.camera.x, -this.height / 2 + this.camera.y);

        // 2. WORLD ELEMENTS (Affected by zoom and pan)

        // Record Trail
        if (this.showRecordPath && this.bestScorePath.length > 0 && this.currentSeed === this.bestScoreSeed) {
            this.ctx.beginPath(); this.ctx.strokeStyle = 'rgba(0, 255, 255, 0.4)'; this.ctx.lineWidth = 2;
            this.ctx.moveTo(this.bestScorePath[0].x, this.bestScorePath[0].y);
            this.bestScorePath.forEach(p => this.ctx.lineTo(p.x, p.y));
            this.ctx.stroke();
        }

        // Trails
        [this.lastPath, this.currentPath].forEach((path, idx) => {
            if (path.length < 2) return;
            this.ctx.beginPath(); this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'; this.ctx.lineWidth = 1;
            this.ctx.moveTo(path[0].x, path[0].y);
            path.forEach(p => this.ctx.lineTo(p.x, p.y));
            this.ctx.stroke();
        });

        // Prediction
        if (this.isAiming) {
            let simP = this.playerPos.copy(), simV = this.dragStart.sub(this.dragCurrent).normalize().mult(Math.min(this.dragStart.sub(this.dragCurrent).mag() * 0.15, CONFIG.maxPower));
            const steps = document.getElementById('full-trajectory-check').checked ? 10000 : CONFIG.predictionSteps;
            for (let i = 0; i < steps; i++) {
                simV = simV.add(this.calculateGravity(simP).mult(CONFIG.timeStep));
                simP = simP.add(simV.mult(CONFIG.timeStep));
                if (this.planets.some(p => simP.dist(p.pos) < p.radius)) break;
                if (i % 5 === 0) {
                    this.ctx.fillStyle = `rgba(0, 255, 255, ${1 - (i / steps)})`;
                    this.ctx.fillRect(simP.x, simP.y, 2, 2);
                }
            }
        }

        // Planets (Anillos, cuerpos, cráteres...)
        this.planets.forEach(p => p.draw(this.ctx));

        this.ctx.save();
        this.ctx.translate(this.targetPos.x, this.targetPos.y);

        // 1. Shadow Glow
        this.ctx.shadowBlur = 20;
        this.ctx.shadowColor = '#ff3333';

        // Outer circle
        this.ctx.beginPath();
        this.ctx.arc(0, 0, 15, 0, Math.PI * 2);
        this.ctx.fillStyle = '#ff3333';
        this.ctx.fill();

        // Reset shadow for inner parts
        this.ctx.shadowBlur = 0;

        // Details
        this.ctx.strokeStyle = 'white';
        this.ctx.lineWidth = 3;
        this.ctx.stroke();
        this.ctx.beginPath();
        this.ctx.arc(0, 0, 5, 0, Math.PI * 2);
        this.ctx.fillStyle = 'white';
        this.ctx.fill();

        this.ctx.restore();

        // Arrows and Player
        this.deadArrows.forEach(a => this.drawArrow(a.pos, a.angle, 'rgba(0, 255, 255, 0.4)'));
        // this.ctx.beginPath(); this.ctx.arc(this.playerPos.x, this.playerPos.y, 8, 0, Math.PI * 2); this.ctx.fillStyle = '#00ccff'; this.ctx.fill();

        // --- STARTING BASE (Always stays at playerPos) ---
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(this.playerPos.x, this.playerPos.y, 15, 0, Math.PI * 2);

        // Create the dashed effect (5px line, 5px gap)
        this.ctx.setLineDash([5, 5]);
        this.ctx.strokeStyle = 'rgba(0, 204, 255, 0.5)';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        // Reset dash so it doesn't affect other drawings
        this.ctx.setLineDash([]);

        // Small static center point to mark the "Launch Pad"
        this.ctx.beginPath();
        this.ctx.arc(this.playerPos.x, this.playerPos.y, 2, 0, Math.PI * 2);
        this.ctx.fillStyle = 'rgba(0, 204, 255, 0.8)';
        this.ctx.fill();
        this.ctx.restore();

        // --- PLAYER / ARROW HEADQUARTERS ---
        this.ctx.beginPath();
        this.ctx.arc(this.playerPos.x, this.playerPos.y, 8, 0, Math.PI * 2);

        // If the arrow is flying, the base looks "empty" (semi-transparent)
        this.ctx.fillStyle = this.arrow.active ? 'rgba(0, 204, 255, 0.3)' : '#00ccff';
        this.ctx.fill();

        if (this.isAiming) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.playerPos.x, this.playerPos.y);
            this.ctx.lineTo(this.dragCurrent.x, this.dragCurrent.y);
            this.ctx.strokeStyle = 'rgba(255,255,255,0.4)'; this.ctx.stroke();
        }

        if (this.arrow.active) this.drawArrow(this.arrow.pos, this.arrow.angle, '#00ffff');

        this.ctx.restore();
    }

    drawArrow(p, a, c) {
        this.ctx.save(); this.ctx.translate(p.x, p.y); this.ctx.rotate(a);
        this.ctx.beginPath(); this.ctx.moveTo(-10, 0); this.ctx.lineTo(10, 0); this.ctx.lineTo(6, -3); this.ctx.moveTo(10, 0); this.ctx.lineTo(6, 3);
        this.ctx.strokeStyle = c; this.ctx.lineWidth = 2; this.ctx.stroke(); this.ctx.restore();
    }

    loop() { this.update(); this.draw(); requestAnimationFrame(() => this.loop()); }
}
