const CONFIG = {
    gravityConstant: 15,
    maxPower: 45,
    timeStep: 0.15,
    predictionSteps: 400,
    planetCountMin: 3,
    planetCountMax: 10,
    maxDeadArrows: 20
};

/**
 * UI & Config Helpers
 */
function updateMinPlanets(val) {
    const min = parseInt(val);
    CONFIG.planetCountMin = min;

    // Ensure max is never lower than min
    if (CONFIG.planetCountMax < min) {
        CONFIG.planetCountMax = min;
        document.getElementById('max-planets-val').innerText = val;
        document.getElementById('max-planets-slider').value = val;
    }

    document.getElementById('min-planets-val').innerText = val;
}

function updateMaxPlanets(val) {
    const max = parseInt(val);
    CONFIG.planetCountMax = max;

    // Ensure min is never higher than max
    if (CONFIG.planetCountMin > max) {
        CONFIG.planetCountMin = max;
        document.getElementById('min-planets-val').innerText = val;
        document.getElementById('min-planets-slider').value = val;
    }

    document.getElementById('max-planets-val').innerText = val;
}

/**
 * Seed Helpers
 */
function copySeed() {
    const seedInput = document.getElementById('seed-input');
    seedInput.select();
    document.execCommand('copy');

    // Optional: visual feedback
    const btn = event.target;
    const originalText = btn.innerText;
    btn.innerText = "✅";
    setTimeout(() => btn.innerText = originalText, 1000);
}

function toggleDebug() {
    const panel = document.getElementById('debug-panel');
    panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
}

function updateGravity(val) {
    CONFIG.gravityConstant = parseFloat(val);
    document.getElementById('gravity-val').innerText = val;
}

function createRandom(seed) {
    // Generate a 128-bit state from the string seed
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
        h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
    }
    let a = h >>> 0, b = h >>> 0, c = h >>> 0, d = h >>> 0;

    // Return a function that works like Math.random()
    return function () {
        a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
        let t = (a + b | 0) + d | 0;
        d = d + 1 | 0;
        a = b ^ b >>> 9;
        b = c + (c << 3) | 0;
        c = (c << 21 | c >>> 11);
        c = c + t | 0;
        return (t >>> 0) / 4294967296;
    };
}

const game = new Game();

// setTimeout(async () => {
//     while (true) {
//         await new Promise(resolve => setTimeout(resolve, 1));
//         let found = false;
//         for (let i = 0; i < game.planets.length; i++) {
//             if (i == 0) continue;
//             const planet = game.planets[i];
//             if (!planet.isBlackHole) {
//                 found = false;
//                 break;
//             }
//             found = true;
//         }
//         if (found) {
//             break;
//         }
//         game.initLevel();
//     }
//     console.log(game);
//     console.log("Found interesting seed:", game.currentSeed);
// }, 1000)

// Interesting seeds
// Black holes!
// 2-nofqt => 1 planet, 1 black hole, 
// 3-rvtw => 1 planet, 2 black holes
// 4-xzsymi => 1 planet, 3 black holes

// 5-2m5o2r => 4 sun, 1 planet