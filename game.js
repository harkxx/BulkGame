const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

window.addEventListener('load', async () => {
    await loadAssets();
    loop();
});

canvas.width = 1000;
canvas.height = 1000;

function loadImage(src) {
    return new Promise(resolve => {
        const img = new Image();

        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

async function loadAssets() {
    const bird = await loadImage('https://i.postimg.cc/SRwChWcM/bulk-Bird-removebg-preview.png');
    const cigarette = await loadImage('https://i.postimg.cc/Gt4WSsFg/marlboro-Red.png');
    const beer = await loadImage('https://i.postimg.cc/6qQZsBTN/beer-Peroni.png');

    assets = {bird, cigarette, beer};
}

let bird = {x: 120, y: 200, w: 105, h: 79.5, vel: 0, gravity: 0.3, jump: -6, flapTimer: 0, wingPulse: 0};
let pipes = [], bonusItems = [], particles = [];
let running = false, gameOver = false;
let score = 0, frame = 0;
let assets;
let pipeSpeed = canvas.width * 0.009;
let bestScore = localStorage.getItem('flappyBestScore') || 0;
let pipeCount = 0;
let bonusItemsInCurrentBatch = 0;
const maxBonusItemsPerBatch = 3;
const pipesPerBatch = 10;
let specialBonusItemSpawned = false;
let pipeShake = false;
let screenShake = 0;
let restartDelay = 0;
let nextToggleScore = 30;
let bgBonusItems = [];
let lastTime = Date.now();
let pipeSpawnTimer = 0;
const pipeSpawnInterval = 1250;

for (let i = 0; i < 200; i++) {
    bgBonusItems.push({x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * 2 + 1});
}

function spawnPipe() {
    const gap = bird.h * 3.5;
    const topH = Math.random() * (canvas.height * 0.4) + 50;
    const pipe = {
        x: canvas.width,
        w: bird.w * 2,
        topH,
        bottomY: topH + gap,
        passed: false,
        phase: Math.random() * Math.PI * 2
    };

    pipes.push(pipe);
    pipeCount++;

    if (bonusItemsInCurrentBatch < maxBonusItemsPerBatch && Math.random() < 0.3) {
        const itemY = topH + gap * 0.5 - 50;

        bonusItems.push({
            x: canvas.width + pipe.w / 2 - 50,
            y: itemY,
            w: 100,
            h: 100,
            collected: false,
            value: 1,
            type: 'cigarette',
            pulse: 0
        });
        bonusItemsInCurrentBatch++;
    }

    if (!specialBonusItemSpawned && Math.random() < 0.1) {
        const itemY = topH + gap * 0.5 - 62.5;

        bonusItems.push({
            x: canvas.width + pipe.w / 2 - 62.5,
            y: itemY,
            w: 125,
            h: 125,
            collected: false,
            value: 3,
            type: 'beer',
            pulse: 0
        });
        specialBonusItemSpawned = true;
    }

    if (pipeCount >= pipesPerBatch) {
        pipeCount = 0;
        bonusItemsInCurrentBatch = 0;
        specialBonusItemSpawned = false;
    }
}

function collided(p) {
    return bird.x < p.x + p.w && bird.x + bird.w > p.x && (bird.y < p.topH || bird.y + bird.h > p.bottomY);
}

function collidedBonusItem(s) {
    return bird.x < s.x + s.w && bird.x + bird.w > s.x && bird.y < s.y + s.h && bird.y + bird.h > s.y;
}

function drawBackground() {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    bgBonusItems.forEach(s => {
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawBird(dt) {
    if (!assets.bird || !running) return;

    ctx.save();

    let rotate = 0;

    if (bird.flapTimer > 0) {
        bird.wingPulse += 0.001;
        rotate = -0.15;
        bird.flapTimer -= dt;
    } else {
        rotate = Math.min(Math.max(bird.vel * 0.05, -0.5), 0.5);
    }

    ctx.translate(bird.x + bird.w / 2, bird.y + bird.h / 2);
    ctx.rotate(rotate);
    ctx.drawImage(assets.bird, -bird.w / 2, -bird.h / 2, bird.w, bird.h);
    ctx.restore();
}

function drawPipes() {
    pipes.forEach(p => {
        let offset = 0;

        if (pipeShake) offset = Math.sin(frame * 0.05 + p.phase) * 20;

        let fillColor = pipeShake ? '#ff0000' : '#32CD32';
        let strokeColor = pipeShake ? '#ff8080' : '#7CFC00';

        ctx.fillStyle = fillColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 6;

        ctx.fillRect(p.x, 0, p.w, p.topH + offset);
        ctx.strokeRect(p.x, 0, p.w, p.topH + offset);

        ctx.fillRect(p.x, p.bottomY + offset, p.w, canvas.height - (p.bottomY + offset));
        ctx.strokeRect(p.x, p.bottomY + offset, p.w, canvas.height - (p.bottomY + offset));
    });
}

function drawBonusItems() {
    bonusItems.forEach(s => {
        if (!s.collected) {
            s.pulse += 0.05;

            let scale = 1 + Math.sin(s.pulse) * 0.15;
            let w = s.w * scale, h = s.h * scale;
            let x = s.x + (s.w - w) / 2, y = s.y + (s.h - h) / 2;

            ctx.shadowColor = (s.type === 'beer') ? 'gold' : 'white';
            ctx.shadowBlur = 20;

            if (s.type === 'beer' && assets.beer) ctx.drawImage(assets.beer, x, y, w, h);
            else if (s.type === 'cigarette' && assets.cigarette) ctx.drawImage(assets.cigarette, x, y, w, h);

            ctx.shadowBlur = 0;
        }
    });
}

function spawnSmoke(x, y) {
    for (let i = 0; i < 10; i++) {
        particles.push({
            x: x + Math.random() * 20 - 10,
            y: y + Math.random() * 20 - 10,
            vx: (Math.random() - 0.5),
            vy: -Math.random() * 1.5 - 0.5,
            alpha: 1,
            size: Math.random() * 8 + 16
        });
    }
}

function drawParticles(dt) {
    particles.forEach((p, i) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= 0.02 * dt;

        ctx.fillStyle = `rgba(200,200,200,${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        if (p.alpha <= 0) particles.splice(i, 1);
    });
}

function flap() {
    if (gameOver && restartDelay > 0) return;

    if (!running) {
        running = true;
        gameOver = false;
        pipes = [];
        bonusItems = [];
        score = 0;
        frame = 0;
        bird.y = 200;
        bird.vel = 0;
        pipeCount = 0;
        bonusItemsInCurrentBatch = 0;
        specialBonusItemSpawned = false;
        pipeShake = false;
    }

    bird.vel = bird.jump;
    bird.flapTimer = 8;
}

window.addEventListener('pointerdown', flap);
window.addEventListener('keydown', e => {
    if (e.code === 'Space') flap();
});

function applyScreenShake() {
    if (screenShake > 0) {
        const dx = (Math.random() - 0.5) * screenShake;
        const dy = (Math.random() - 0.5) * screenShake;

        ctx.translate(dx, dy);
        screenShake *= 0.8;

        if (screenShake < 1) screenShake = 0;
    }
}

function handleGameOver() {
    running = false;
    gameOver = true;
    screenShake = 20;
    restartDelay = 500;
}

function loop() {
    const now = Date.now();
    const delta = now - lastTime;
    const dt = delta / (1000 / 60);

    lastTime = now;
    restartDelay -= delta;

    if (restartDelay < 0) restartDelay = 0;

    ctx.save();
    applyScreenShake();
    drawBackground();
    drawPipes();
    drawBonusItems();
    drawBird(dt);
    drawParticles(dt);
    ctx.restore();

    if (!running && !gameOver) {
        ctx.fillStyle = 'white';
        ctx.font = `bold 48px 'Arial Black', Arial`;
        ctx.textAlign = 'center';
        ctx.fillText('PRESS SPACE TO START', canvas.width / 2, canvas.height / 2);
    } else if (gameOver) {
        const boxW = 400, boxH = 220;
        const boxX = canvas.width / 2 - boxW / 2;
        const boxY = canvas.height / 2 - boxH / 2;

        let grad = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);

        grad.addColorStop(0, 'rgba(0,0,0,0.9)');
        grad.addColorStop(1, 'rgba(50,50,50,0.9)');
        ctx.fillStyle = grad;
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 4;

        ctx.beginPath();
        ctx.moveTo(boxX + 20, boxY);
        ctx.lineTo(boxX + boxW - 20, boxY);
        ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + 20);
        ctx.lineTo(boxX + boxW, boxY + boxH - 20);
        ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - 20, boxY + boxH);
        ctx.lineTo(boxX + 20, boxY + boxH);
        ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - 20);
        ctx.lineTo(boxX, boxY + 20);
        ctx.quadraticCurveTo(boxX, boxY, boxX + 20, boxY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'white';
        ctx.font = `bold 48px 'Arial Black', Arial`;
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', canvas.width / 2, boxY + 60);

        ctx.font = `28px 'Verdana', Arial`;
        ctx.fillText('Score: ' + score, canvas.width / 2, boxY + 120);
        ctx.fillText('Best: ' + bestScore, canvas.width / 2, boxY + 160);

        const pulse = 1 + Math.sin(frame * 0.1) * 0.1;

        ctx.save();
        ctx.translate(canvas.width / 2, boxY + 200);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = 'yellow';
        ctx.font = 'bold 24px Arial';
        ctx.fillText('Press Space to Restart', 0, 0);
        ctx.restore();
    } else {
        bird.vel += (bird.gravity + 0.15) * dt;
        bird.y += (bird.vel - 2) * dt;

        if (bird.y + bird.h >= canvas.height) {
            handleGameOver();
        }

        if (bird.y < 0) {
            bird.y = 0;
            bird.vel = 0;
        }

        pipeSpawnTimer += delta;

        if (pipeSpawnTimer >= pipeSpawnInterval) {
            spawnPipe();
            pipeSpawnTimer = 0;
        }

        pipes.forEach((p, i) => {
            p.x -= pipeSpeed * dt;

            if (!p.passed && p.x + p.w < bird.x) {
                score++;
                p.passed = true;
            }
            if (collided(p)) {
                handleGameOver();
            }
            if (p.x + p.w < 0) pipes.splice(i, 1);
        });

        bonusItems.forEach((s, i) => {
            s.x -= pipeSpeed * dt;

            if (!s.collected && collidedBonusItem(s)) {
                score += s.value;
                s.collected = true;

                if (s.type === 'cigarette') spawnSmoke(s.x + s.w / 2, s.y + s.h / 2);
            }

            if (s.x + s.w < 0) bonusItems.splice(i, 1);
        });

        if (score >= 30 && score >= nextToggleScore) {
            pipeShake = !pipeShake;
            screenShake = pipeShake ? 15 : 0;
            nextToggleScore = score + 10 + Math.floor(Math.random() * 11);
        } else if (score < 30) {
            pipeShake = false;
        }

        if (frame % 75 === 0) pipeSpeed += 0.005 * dt;

        frame++;

        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.font = `bold 72px 'Arial Black', Arial`;
        ctx.shadowColor = 'black';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 2;
        ctx.fillText(score, canvas.width / 2, 80);
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
    }

    if (gameOver && score > bestScore) {
        bestScore = score;
        localStorage.setItem('flappyBestScore', bestScore);
    }

    requestAnimationFrame(loop);
}
