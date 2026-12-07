class Planet {

    pos = new Vector(0, 0);
    radius = 0;
    originalRadius = 0;
    mass = 0;
    isSun = false;
    rng = null;

    hasRings = false;
    rings = []
    craters = [];


    constructor(x, y, radius, rng, isSun = false) {
        // Core physics properties
        this.pos = new Vector(x, y);
        this.radius = radius;
        this.originalRadius = radius;
        this.mass = this.calculateMass(radius);
        this.isSun = isSun;
        this.rng = rng;

        this.hasRings = false;

        this.rings = [];
        this.craters = [];

    }

    initialize() {
        if (this.isSun) {
            const typeRoll = this.rng();
            if (typeRoll < 0.05) {
                // Black hole
                this.isBlackHole = true;
                this.sunColors = { main: '#fff', glow: '#6600ff' };
                this.mass = this.calculateMass(this.originalRadius) * 2; // Before touching the radius
                this.radius = this.originalRadius * 0.2; // Small
                this.hue = 280;
                this.color = '#000000';
                this.hasRings = true;
            } else if (typeRoll < 0.6) {
                // Yellow star
                this.sunColors = { main: '#ffcc00', glow: '#ffcc00' };
                this.radius = this.originalRadius * 1.2;
                this.mass = this.calculateMass(this.originalRadius) * 1.2;
                this.hue = 45;
            } else if (typeRoll < 0.85) {
                // Red star
                this.sunColors = { main: '#ff4400', glow: '#ff4400' };
                this.mass = this.calculateMass(this.originalRadius) * 1.5;
                this.radius = this.originalRadius;
                this.hue = 10;
            } else {
                // Blue star
                this.sunColors = { main: '#00ccff', glow: '#00ccff' };
                this.mass = this.calculateMass(this.originalRadius) * 2.5;
                this.radius = this.originalRadius * 1.5;
                this.hue = 195;
            }
            this.color = this.sunColors.main;
        } else {
            const hue = Math.floor(this.rng() * 360);
            this.color = `hsl(${hue}, 80%, 60%)`;
            this.hue = hue;
        }


        // 15% chance to have at least one ring
        if ((!this.isSun && this.rng() > 0.85) || this.hasRings) {
            this.calculateRings()
        }

        /**
         * CRATER GENERATION
         */
        if (!this.isSun) {
            this.calculateCraters();
        }
    }

    calculateRings() {
        this.rings = [];
        this.ringAngle = this.rng() * Math.PI;

        this.ringColor = `hsla(${this.hue}, 30%, 30%, 0.6)`;

        const ringRoll = this.rng();
        let numRings = 1;
        if (ringRoll < 0.1) numRings = 5;
        else if (ringRoll < 0.25) numRings = 4;
        else if (ringRoll < 0.4) numRings = 3;
        else if (ringRoll < 0.9) numRings = 2;
        else numRings = 1;



        // Los soles suelen tener discos más grandes, los planetas más ceñidos
        let currentRadius = this.radius * (this.isSun ? 2.0 : 1.6);

        if (this.isBlackHole) {
            numRings = 1;
            this.ringColor = `hsla(0, 0%, 100%, 0.6)`;
            currentRadius = this.radius;
        }

        for (let i = 0; i < numRings; i++) {
            let gap = this.rng() * 12 + 4;
            let rSize = currentRadius + gap; // Black holes have tighter rings
            let thickness = (this.rng() * 14 + 0.8);

            this.rings.push({
                size: rSize,
                width: thickness
            });

            currentRadius = rSize + (thickness / 2);
        }
    }

    calculateCraters() {
        this.craters = [];
        const density = this.rng() * 1.0 + 0.5;
        const numCraters = Math.floor((this.radius / 5) * density);

        for (let i = 0; i < numCraters; i++) {
            const a = this.rng() * Math.PI * 2;

            /**
             * Using sqrt for uniform distribution and rng() for seed consistency
             */
            const d = Math.sqrt(this.rng()) * (this.radius * 1.05);

            // Scale crater radius using seeded rng()
            const r = (this.rng() * (this.radius * 0.25) + 2);

            this.craters.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r });
        }
    }

    calculateMass(radius) {
        return radius * radius;
    }

    /**
     * MAIN DRAW METHOD
     * Executes in specific layers to handle transparency and 3D overlaps.
     */
    draw(ctx) {
        // 1. OUTER ATMOSPHERE / ACCRETION GLOW
        ctx.save();
        // const isRadiant = this.isSun || this.isBlackHole;
        // const pulse = isRadiant ? Math.sin(Date.now() / 600) * (this.radius * 0.1) : 0;

        // Black Holes have a much larger gravitational lensing area
        const haloScale = this.isBlackHole ? 5 : 2.5;

        const gradient = ctx.createRadialGradient(
            this.pos.x, this.pos.y, this.radius * 0.8, // Start slightly inside the rim
            this.pos.x, this.pos.y, this.radius * haloScale /*+ pulse*/
        );

        if (this.isBlackHole) {
            // High contrast for Black Hole: Bright white rim to dark purple/transparent
            gradient.addColorStop(0, this.sunColors.main);
            gradient.addColorStop(0.1, this.sunColors.glow);
            gradient.addColorStop(1, 'transparent');
        } else if (this.isSun) {
            gradient.addColorStop(0, this.sunColors.main);
            gradient.addColorStop(0.01, this.sunColors.glow);
            gradient.addColorStop(1, 'transparent');
        } else {
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        }

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, this.radius * haloScale /*+ pulse*/, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2. BACK RINGS (Behind the body)
        if (this.rings.length > 0) this.drawRings(ctx, true);

        // 3. MAIN BODY (The solid disk)
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);

        if (!this.isBlackHole) {
            // Only planets and suns have a soft outer glow shadow
            ctx.shadowBlur = 20;
            ctx.shadowColor = this.color;
        }

        // Fill the core: Absolute black for the Black Hole
        ctx.fillStyle = this.color;
        ctx.fill();

        // 4. OVERLAY DETAILS (Craters or Event Horizon rim)
        if (this.isBlackHole) {
            // A sharp white line at the very edge of the black circle
            // This represents the photon sphere
            ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Internal Fade: Makes the center feel even deeper
            const innerShadow = ctx.createRadialGradient(
                this.pos.x, this.pos.y, this.radius * 0.9,
                this.pos.x, this.pos.y, this.radius
            );
            innerShadow.addColorStop(0, 'black');
            innerShadow.addColorStop(1, 'rgba(255, 255, 255, 0.3)');
            ctx.fillStyle = innerShadow;
            ctx.fill();
        } else if (!this.isSun) {
            // Planet craters
            ctx.clip();
            this.craters.forEach(c => {
                ctx.beginPath();
                ctx.arc(this.pos.x + c.x, this.pos.y + c.y, c.r, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(0,0,0,0.25)';
                ctx.fill();
            });
        }
        ctx.restore();

        // 5. FRONT RINGS (In front of the body)
        if (this.rings.length > 0) this.drawRings(ctx, false);
    }
    /**
     * RING HELPER
     * Uses Canvas transformations to simulate 3D perspective.
     * @param {CanvasRenderingContext2D} ctx 
     * @param {boolean} isBack - If true, draws the top half. If false, draws the bottom half.
     */
    drawRings(ctx, isBack) {
        if (this.rings.length === 0) return;

        ctx.save();
        ctx.translate(this.pos.x, this.pos.y);
        ctx.rotate(this.ringAngle);

        // Perspective compression (3:1 ratio)
        ctx.scale(1, 0.3);

        /**
         * Logic for 3D overlap.
         * Back half: from PI to 2*PI (top arc)
         * Front half: from 0 to PI (bottom arc)
         */
        const start = isBack ? Math.PI : 0;
        const end = isBack ? Math.PI * 2 : Math.PI;

        // Draw every ring stored in the array
        this.rings.forEach(ring => {
            ctx.beginPath();
            ctx.arc(0, 0, ring.size, start, end);

            /**
             * Visual polish
             * We slightly vary the opacity based on the width to give it more depth.
             * Thicker rings feel more solid, thinner ones more ethereal.
             */
            ctx.globalAlpha = (ring.width / 5 + 0.5);
            if (isBack) {
                ctx.globalAlpha *= 0.9; // Back rings are more faded
            }

            ctx.strokeStyle = this.ringColor;
            ctx.lineWidth = ring.width;

            // Round caps make the joints between halves invisible
            ctx.lineCap = 'butt';
            ctx.stroke();
        });

        ctx.restore();
        // Reset alpha so it doesn't affect other drawing operations
        ctx.globalAlpha = 1.0;
    }
}
