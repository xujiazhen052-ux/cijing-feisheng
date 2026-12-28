(function (global) {
  'use strict';

  const imgCache = {};
  function getImg(src) {
    if (!src) return null;
    if (!imgCache[src]) {
      const im = new Image();
      im.src = src;
      imgCache[src] = im;
    }
    const cached = imgCache[src];
    return (cached.complete && cached.naturalWidth > 0) ? cached : null;
  }

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let t = 0;

  const scene = {
    heroPortrait: 'assets/xianxia-hero.jpg',
    heroName: '太和丹宗',
    heroRealm: '炼气初期',
    heroHp: 68,
    heroMaxHp: 68,
    heroShield: 0,
    heroCombo: 0,
    heroWeak: 0,
    heroBuffCount: 0,
    enemyIcon: 'rune',
    enemyName: '双纹傀儡',
    enemyBadge: '',
    enemyHp: 56,
    enemyMaxHp: 56,
    enemyShield: 0,
    enemyVuln: 0,
    enemyIsBoss: false,
    enemyIsElite: false,
    intent: { kind: 'attack', dmg: 12, shield: 0, label: '妖气反击 12' },
    heroLunge: 0,
    enemyLunge: 0,
    heroFlash: 0,
    enemyFlash: 0,
    shake: 0,
    vignetteCrimson: 0,
    goldFlash: 0,
    particles: [],
    slashes: [],
    rings: [],
    floats: [],
    petals: []
  };

  function initPetals() {
    scene.petals = [];
    for (let i = 0; i < 24; i++) {
      scene.petals.push({
        x: Math.random(),
        y: Math.random(),
        size: 3 + Math.random() * 4,
        vx: -0.0005 - Math.random() * 0.0007,
        vy: 0.00035 + Math.random() * 0.0006,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.04,
        kind: i % 3 === 0 ? 'petal' : 'qi',
        phase: Math.random() * Math.PI * 2
      });
    }
  }
  initPetals();

  function attach(canvasEl) {
    detach();
    if (!canvasEl) return;
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    getImg('assets/xianxia-cover.jpg');
    loop();
  }

  function detach() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    canvas = null;
    ctx = null;
  }

  function syncState(data) { Object.assign(scene, data); }

  function spawnBurst(xFrac, yFrac, color, count, speedScale) {
    const n = count || 22;
    const sp = speedScale || 1;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.6 + Math.random() * 4.6) * sp;
      scene.particles.push({
        xFrac: xFrac, yFrac: yFrac,
        dx: Math.cos(ang) * spd, dy: Math.sin(ang) * spd - 0.7,
        xOff: 0, yOff: 0,
        r: 2.2 + Math.random() * 3.8,
        life: 1, decay: 0.02 + Math.random() * 0.024, color: color
      });
    }
  }

  function pushFloat(text, xFrac, yFrac, color, size) {
    scene.floats.push({
      text: text, xFrac: xFrac, yFrac: yFrac,
      yOff: 0, vy: -2.1, color: color || '#148f77', size: size || 22, life: 1
    });
  }

  function triggerPlayerStrike(dmg, isCrit, style) {
    scene.heroLunge = 1;
    scene.enemyFlash = 1;
    scene.shake = isCrit ? 11 : 5;
    const col = style === 'sonic' ? '#2589bd' : (isCrit ? '#d64933' : '#148f77');

    scene.slashes.push({ fromX: 0.24, fromY: 0.54, toX: 0.77, toY: 0.48, color: col, width: isCrit ? 7 : 4.5, life: 1 });
    scene.rings.push({ xFrac: 0.78, yFrac: 0.48, r: 12, maxR: isCrit ? 110 : 72, color: col, life: 1 });
    spawnBurst(0.78, 0.48, col, isCrit ? 34 : 20, isCrit ? 1.3 : 1);
    pushFloat('-' + dmg + (isCrit ? ' 暴击!' : ''), 0.78, 0.31, isCrit ? '#c8341e' : '#0f7360', isCrit ? 27 : 22);
  }

  function triggerDirectSpell(dmg, brokeShield) {
    scene.enemyFlash = 1;
    scene.shake = 7;
    scene.rings.push({ xFrac: 0.78, yFrac: 0.48, r: 10, maxR: 105, color: '#2589bd', life: 1 });
    spawnBurst(0.78, 0.48, '#2589bd', 26, 1.15);
    pushFloat('-' + dmg + (brokeShield ? ' 碎甲!' : ''), 0.78, 0.31, '#1b6e9e', 23);
  }

  function triggerEnemyStrike(hpLoss, blocked) {
    scene.enemyLunge = 1;
    scene.heroFlash = 1;
    scene.shake = hpLoss > 0 ? 10 : 4;
    if (hpLoss > 0) scene.vignetteCrimson = 0.75;

    scene.slashes.push({ fromX: 0.74, fromY: 0.48, toX: 0.22, toY: 0.50, color: hpLoss > 0 ? '#d64933' : '#2589bd', width: 5, life: 1 });
    if (blocked > 0) {
      scene.rings.push({ xFrac: 0.22, yFrac: 0.50, r: 20, maxR: 88, color: '#2589bd', life: 1 });
      spawnBurst(0.22, 0.50, '#2589bd', 16, 0.95);
    }
    if (hpLoss > 0) {
      spawnBurst(0.22, 0.50, '#d64933', 24, 1.1);
      pushFloat('-' + hpLoss + ' 气血', 0.22, 0.31, '#c8341e', 24);
    } else {
      pushFloat('灵盾尽挡!', 0.22, 0.31, '#1b6e9e', 21);
    }
  }

  function triggerCardSpell(cardType, callout) {
    const colorMap = { attack: '#d64933', defense: '#2589bd', tactic: '#148f77', power: '#7c52c9' };
    const col = colorMap[cardType] || '#148f77';
    scene.rings.push({ xFrac: 0.22, yFrac: 0.50, r: 14, maxR: 84, color: col, life: 1 });
    spawnBurst(0.22, 0.50, col, 15, 0.8);
    if (callout) pushFloat(callout, 0.25, 0.25, col, 18);
  }

  function triggerShieldBreak() {
    scene.shake = 6;
    scene.rings.push({ xFrac: 0.78, yFrac: 0.48, r: 16, maxR: 98, color: '#148f77', life: 1 });
    spawnBurst(0.78, 0.48, '#19a88c', 24, 1.2);
    pushFloat('阵眼告破!', 0.78, 0.26, '#0f7360', 21);
  }

  function triggerHeal(amt) {
    spawnBurst(0.22, 0.52, '#148f77', 18, 0.7);
    pushFloat('+' + amt + ' 气血', 0.22, 0.30, '#0f7360', 21);
  }

  function triggerXpGain(amt) {
    pushFloat('+' + amt + ' 修为', 0.50, 0.24, '#b8720e', 19);
  }

  function triggerBreakthrough(realmName) {
    scene.goldFlash = 0.9;
    scene.rings.push({ xFrac: 0.22, yFrac: 0.50, r: 10, maxR: 150, color: '#e09b2d', life: 1 });
    scene.rings.push({ xFrac: 0.22, yFrac: 0.50, r: 22, maxR: 120, color: '#19a88c', life: 1 });
    spawnBurst(0.22, 0.50, '#e09b2d', 42, 1.45);
    pushFloat('境界突破 · ' + realmName + '!', 0.50, 0.42, '#b36b00', 27);
  }

  function drawInkSpiritDemon(c, cx, cy, r, icon, bob) {
    c.save();
    c.translate(cx, cy + bob);

    // Outer rotating Bagua / Talisman ring
    const accent = scene.enemyIsBoss ? '#c8341e' : (scene.enemyIsElite ? '#b86a14' : '#1b5e54');
    c.strokeStyle = scene.enemyIsBoss ? 'rgba(200, 52, 30, 0.55)' : 'rgba(20, 143, 119, 0.48)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, 0, r * 0.98, t * 0.014, t * 0.014 + Math.PI * 1.45);
    c.stroke();

    c.strokeStyle = 'rgba(201, 133, 30, 0.45)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, 0, r * 0.80, -t * 0.02, -t * 0.02 + Math.PI * 1.2);
    c.stroke();

    // Inner ink-wash medallion with rice-paper glow
    const grad = c.createRadialGradient(0, -10, 4, 0, 0, r * 0.72);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.65, scene.enemyIsBoss ? '#fdece8' : '#e6f3ef');
    grad.addColorStop(1, scene.enemyIsBoss ? '#f4cfc8' : '#cde4dd');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(0, 0, r * 0.70, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = accent;
    c.lineWidth = 2.6;
    c.stroke();

    if (scene.enemyFlash > 0.05) {
      c.fillStyle = 'rgba(255, 255, 255, ' + (scene.enemyFlash * 0.65) + ')';
      c.beginPath(); c.arc(0, 0, r * 0.70, 0, Math.PI * 2); c.fill();
    }

    // Crisp Chinese calligraphic ink-spirit glyph
    c.strokeStyle = accent;
    c.fillStyle = accent;
    c.lineWidth = 2.6;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (icon === 'boss_echo') {
      c.beginPath();
      c.arc(0, 0, 11, 0, Math.PI * 2);
      c.moveTo(-24, -10); c.quadraticCurveTo(-30, 0, -24, 10);
      c.moveTo(24, -10); c.quadraticCurveTo(30, 0, 24, 10);
      c.moveTo(-17, -18); c.quadraticCurveTo(0, -28, 17, -18);
      c.moveTo(-17, 18); c.quadraticCurveTo(0, 28, 17, 18);
      c.stroke();
    } else if (icon === 'sphinx') {
      c.beginPath();
      c.moveTo(-20, -20); c.lineTo(-8, -11); c.lineTo(8, -11); c.lineTo(20, -20);
      c.lineTo(16, 12); c.lineTo(0, 23); c.lineTo(-16, 12); c.closePath();
      c.stroke();
      c.beginPath(); c.arc(-8, -1, 4.5, 0, Math.PI * 2); c.arc(8, -1, 4.5, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(-3, 7); c.lineTo(0, 12); c.lineTo(3, 7); c.closePath(); c.fill();
    } else if (icon === 'wave') {
      c.beginPath();
      c.moveTo(-24, 0); c.lineTo(-13, 0); c.lineTo(-7, -16); c.lineTo(2, 16); c.lineTo(10, -13); c.lineTo(17, 5); c.lineTo(24, 0);
      c.stroke();
    } else if (icon === 'mask') {
      c.beginPath();
      c.moveTo(-18, -14); c.lineTo(18, -14); c.lineTo(14, 11); c.lineTo(0, 20); c.lineTo(-14, 11); c.closePath();
      c.stroke();
      c.beginPath(); c.arc(-6, -2, 2.8, 0, Math.PI * 2); c.arc(6, -2, 2.8, 0, Math.PI * 2); c.fill();
    } else if (icon === 'scale') {
      c.beginPath();
      c.moveTo(0, -20); c.lineTo(0, 18); c.moveTo(-18, -9); c.lineTo(18, -9);
      c.moveTo(-18, -9); c.lineTo(-24, 7); c.lineTo(-12, 7); c.closePath();
      c.moveTo(18, -9); c.lineTo(12, 7); c.lineTo(24, 7); c.closePath();
      c.stroke();
    } else if (icon === 'shield') {
      c.beginPath();
      c.moveTo(0, -22); c.lineTo(20, -12); c.lineTo(16, 9); c.lineTo(0, 22); c.lineTo(-16, 9); c.lineTo(-20, -12); c.closePath();
      c.stroke();
    } else if (icon === 'compass') {
      c.beginPath();
      c.moveTo(0, -22); c.lineTo(8, 0); c.lineTo(0, 22); c.lineTo(-8, 0); c.closePath();
      c.stroke();
    } else {
      c.beginPath();
      c.rect(-15, -15, 30, 30);
      c.moveTo(-6, -15); c.lineTo(-6, 15); c.moveTo(6, -15); c.lineTo(6, 15);
      c.stroke();
    }

    c.restore();
  }

  function drawHeroCultivator(c, cx, cy, r, bob, flashAlpha) {
    c.save();
    c.translate(cx, cy + bob);

    // Subtle lotus-jade spirit halo
    const halo = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.18);
    halo.addColorStop(0, 'rgba(20, 143, 119, 0.20)');
    halo.addColorStop(1, 'rgba(20, 143, 119, 0)');
    c.fillStyle = halo;
    c.beginPath(); c.arc(0, 0, r * 1.18, 0, Math.PI * 2); c.fill();

    // Inner jade-porcelain medallion
    const grad = c.createRadialGradient(0, -10, 4, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#e5f5f0');
    grad.addColorStop(1, '#c3e4da');
    c.fillStyle = grad;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();

    // Stylized Ink-Wash Sword Cultivator figure inside medallion
    c.save();
    c.beginPath(); c.arc(0, 0, r - 2, 0, Math.PI * 2); c.clip();
    // Flowing white-celadon Hanfu shoulders
    c.fillStyle = '#1b6d5d';
    c.beginPath();
    c.moveTo(-r * 0.72, r * 0.98);
    c.quadraticCurveTo(-r * 0.48, r * 0.18, 0, r * 0.14);
    c.quadraticCurveTo(r * 0.48, r * 0.18, r * 0.72, r * 0.98);
    c.closePath();
    c.fill();
    // Inner white lapel
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(-r * 0.24, r * 0.18);
    c.lineTo(0, r * 0.62);
    c.lineTo(r * 0.24, r * 0.18);
    c.closePath();
    c.fill();
    // Cultivator head & hair bun with jade pin
    c.fillStyle = '#fcebe0';
    c.beginPath(); c.arc(0, -r * 0.14, r * 0.27, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#18302c';
    c.beginPath(); c.arc(0, -r * 0.21, r * 0.28, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    c.beginPath(); c.arc(0, -r * 0.50, r * 0.13, 0, Math.PI * 2); c.fill();
    // Jade hairpin
    c.strokeStyle = '#19a88c';
    c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-r * 0.26, -r * 0.50); c.lineTo(r * 0.26, -r * 0.50); c.stroke();
    // Orbiting flying jade sword behind shoulder
    c.strokeStyle = '#c9851e';
    c.lineWidth = 2.6;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(r * 0.34, -r * 0.56); c.lineTo(r * 0.64, r * 0.22); c.stroke();
    c.restore();

    if (flashAlpha > 0.02) {
      c.fillStyle = 'rgba(255, 255, 255, ' + (flashAlpha * 0.6) + ')';
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    }

    // Crisp celadon-jade & white double rim
    c.strokeStyle = scene.heroShield > 0 ? '#2589bd' : '#148f77';
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r + 1.5, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    c.lineWidth = 1.6;
    c.beginPath(); c.arc(0, 0, r + 5.5, 0, Math.PI * 2); c.stroke();
    c.restore();
  }

  function drawPlateBar(c, cx, y, w, ratio, fillCol, shieldVal, labelText) {
    c.save();
    // Clean frosted rice-paper backing plate for ultra-crisp daylight readability
    const px = cx - w / 2 - 12;
    c.fillStyle = 'rgba(255, 255, 255, 0.90)';
    c.strokeStyle = 'rgba(20, 143, 119, 0.25)';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(px, y - 4, w + 24, 34, 8);
    c.fill();
    c.stroke();

    // Bar track
    const bx = cx - w / 2;
    c.fillStyle = '#ddebe7';
    c.beginPath();
    c.roundRect(bx, y + 1, w, 9, 4.5);
    c.fill();

    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0) {
      c.fillStyle = fillCol;
      c.beginPath();
      c.roundRect(bx, y + 1, Math.max(9, w * clamped), 9, 4.5);
      c.fill();
    }
    if (shieldVal > 0) {
      c.strokeStyle = '#2589bd';
      c.lineWidth = 1.8;
      c.beginPath();
      c.roundRect(bx - 1, y, w + 2, 11, 5.5);
      c.stroke();
    }

    c.font = '700 12.5px "Plus Jakarta Sans", "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#18302c';
    c.fillText(labelText, cx, y + 24);
    c.restore();
  }

  function renderFrame() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 960;
    const h = canvas.clientHeight || 214;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    if (scene.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * scene.shake, (Math.random() - 0.5) * scene.shake * 0.55);
      scene.shake *= 0.82;
    } else scene.shake = 0;

    // 1. Fresh Sunlit Qinglv Shanshui Cloud-Peak Dueling Platform
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#dff1ec');
    sky.addColorStop(0.55, '#eef8f5');
    sky.addColorStop(1, '#e4f0ec');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const bgImg = getImg('assets/xianxia-cover.jpg');
    if (bgImg) {
      const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
      const boxRatio = w / h;
      let dw = w, dh = h, dx = 0, dy = 0;
      if (boxRatio > imgRatio) { dh = w / imgRatio; dy = (h - dh) * 0.32; }
      else { dw = h * imgRatio; dx = (w - dw) * 0.5; }
      ctx.globalAlpha = 0.52;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      ctx.globalAlpha = 1;
    }

    // Layered watercolor celadon mountains + cloud-stone dueling courtyard floor
    ctx.fillStyle = 'rgba(20, 143, 119, 0.10)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.18, h * 0.42, w * 0.36, h * 0.68);
    ctx.quadraticCurveTo(w * 0.54, h * 0.38, w * 0.74, h * 0.66);
    ctx.quadraticCurveTo(w * 0.88, h * 0.46, w, h * 0.65);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fill();

    // Pale jade stone courtyard deck in bottom 30%
    const deckY = h * 0.72;
    const deckGrad = ctx.createLinearGradient(0, deckY, 0, h);
    deckGrad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
    deckGrad.addColorStop(1, 'rgba(222, 239, 234, 0.94)');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, deckY, w, h - deckY);
    ctx.strokeStyle = 'rgba(20, 143, 119, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, deckY); ctx.lineTo(w, deckY); ctx.stroke();

    // Subtle central Taiji / Bagua spirit-formation floor ring
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 143, 119, 0.18)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(w * 0.5, deckY + (h - deckY) * 0.42, w * 0.18, 16, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(w * 0.5, deckY + (h - deckY) * 0.42, w * 0.12, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Drifting Peach Blossoms & Celadon Qi Motes
    scene.petals.forEach(function (p) {
      p.x += p.vx + Math.sin(t * 0.02 + p.phase) * 0.00025;
      p.y += p.vy;
      p.rot += p.vrot;
      if (p.x < -0.05) p.x = 1.05;
      if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
      ctx.save();
      ctx.translate(p.x * w, p.y * h);
      ctx.rotate(p.rot);
      if (p.kind === 'petal') {
        ctx.fillStyle = 'rgba(242, 152, 165, 0.72)';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(20, 143, 119, 0.26)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    const heroX = w * 0.22 + scene.heroLunge * 52;
    const heroY = h * 0.46;
    const enemyX = w * 0.78 - scene.enemyLunge * 52;
    const enemyY = h * 0.45;
    const bobHero = Math.sin(t * 0.05) * 3;
    const bobEnemy = Math.sin(t * 0.055 + 1.4) * 4;
    const avatarR = Math.min(48, Math.max(36, h * 0.22));

    // Soft stone-shadow ellipses
    ctx.fillStyle = 'rgba(20, 62, 56, 0.16)';
    ctx.beginPath(); ctx.ellipse(heroX, heroY + avatarR + 12, avatarR * 0.88, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(enemyX, enemyY + avatarR + 12, avatarR * 0.92, 9, 0, 0, Math.PI * 2); ctx.fill();

    // 2. Hero Cultivator + Jade Qi Aura + Azure Shield Hexagram
    if (scene.heroBuffCount > 0) {
      const aura = ctx.createRadialGradient(heroX, heroY + bobHero, avatarR * 0.5, heroX, heroY + bobHero, avatarR + 24);
      aura.addColorStop(0, 'rgba(20, 143, 119, 0.30)');
      aura.addColorStop(1, 'rgba(20, 143, 119, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(heroX, heroY + bobHero, avatarR + 24, 0, Math.PI * 2); ctx.fill();
    }

    drawHeroCultivator(ctx, heroX, heroY, avatarR, bobHero, scene.heroFlash);

    if (scene.heroShield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(37, 137, 189, ' + (0.65 + 0.2 * Math.sin(t * 0.08)) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6 + Math.sin(t * 0.02) * 0.05;
        const px = heroX + Math.cos(a) * (avatarR + 12);
        const py = heroY + bobHero + Math.sin(a) * (avatarR + 12);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Spirit-Demon / Boss
    if (scene.enemyVuln > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(214, 73, 51, 0.72)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(enemyX, enemyY + bobEnemy, avatarR + 14, t * 0.03, t * 0.03 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawInkSpiritDemon(ctx, enemyX, enemyY, scene.enemyIsBoss ? avatarR + 5 : avatarR, scene.enemyIcon, bobEnemy);

    if (scene.enemyShield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(37, 137, 189, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(enemyX, enemyY + bobEnemy, avatarR + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Frosted Rice-Paper HP Plates
    const barW = Math.min(185, w * 0.24);
    const plateY = h - 38;
    drawPlateBar(ctx, heroX, plateY, barW, scene.heroHp / Math.max(1, scene.heroMaxHp), '#148f77', scene.heroShield,
      scene.heroName + ' · ' + scene.heroHp + '/' + scene.heroMaxHp + (scene.heroShield > 0 ? ' 🛡️' + scene.heroShield : ''));
    drawPlateBar(ctx, enemyX, plateY, barW, scene.enemyHp / Math.max(1, scene.enemyMaxHp), '#d64933', scene.enemyShield,
      scene.enemyName + ' · ' + scene.enemyHp + '/' + scene.enemyMaxHp + (scene.enemyShield > 0 ? ' 🛡️' + scene.enemyShield : ''));

    // 5. Enemy Intent Seal Pill above Enemy
    if (scene.intent && scene.enemyHp > 0) {
      const iy = Math.max(20, enemyY - avatarR - 18);
      const isHeavy = scene.intent.kind === 'heavy';
      const intentText = (isHeavy ? '🔥 ' : (scene.intent.kind === 'shield' ? '🛡️ ' : (scene.intent.kind === 'weaken' ? '⚡ ' : '⚔️ '))) + scene.intent.label;
      ctx.font = '700 12.5px "Plus Jakarta Sans", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(intentText).width + 22;
      ctx.fillStyle = isHeavy ? 'rgba(214, 73, 51, 0.92)' : 'rgba(255, 255, 255, 0.93)';
      ctx.strokeStyle = isHeavy ? '#a62815' : 'rgba(214, 73, 51, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(enemyX - tw / 2, iy - 12, tw, 24, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isHeavy ? '#ffffff' : '#b8321e';
      ctx.textAlign = 'center';
      ctx.fillText(intentText, enemyX, iy + 4.5);
    }

    // 6. Hero Combo / Realm Pill above Hero
    const topHeroLabel = scene.heroCombo > 0 ? ('⚡ ' + scene.heroCombo + ' 连击 · ' + scene.heroRealm) : scene.heroRealm;
    ctx.font = '700 12px "Plus Jakarta Sans", "Microsoft YaHei", sans-serif';
    const htw = ctx.measureText(topHeroLabel).width + 20;
    const hy = Math.max(20, heroY - avatarR - 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = 'rgba(20, 143, 119, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(heroX - htw / 2, hy - 11, htw, 22, 11); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0f7360';
    ctx.textAlign = 'center';
    ctx.fillText(topHeroLabel, heroX, hy + 4);

    if (scene.enemyVuln > 0) {
      ctx.font = '700 12px "Plus Jakarta Sans", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#b8321e';
      ctx.fillText('破绽 ×1.5（' + scene.enemyVuln + '回合）', enemyX, plateY - 9);
    }
    if (scene.heroWeak > 0) {
      ctx.font = '700 12px "Plus Jakarta Sans", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#b8321e';
      ctx.fillText('心神紊乱（-20% 伤 · ' + scene.heroWeak + '回合）', heroX, plateY - 9);
    }

    // 7. Sword-Qi Slashes, Shockwave Rings, Particles, Floating Text
    for (let i = scene.slashes.length - 1; i >= 0; i--) {
      const s = scene.slashes[i];
      ctx.save();
      ctx.globalAlpha = s.life;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * s.life;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.fromX * w, s.fromY * h);
      ctx.quadraticCurveTo((s.fromX + s.toX) * 0.5 * w, (s.fromY + s.toY) * 0.5 * h - 36, s.toX * w, s.toY * h);
      ctx.stroke();
      ctx.restore();
      s.life -= 0.065;
      if (s.life <= 0) scene.slashes.splice(i, 1);
    }

    for (let i = scene.rings.length - 1; i >= 0; i--) {
      const r = scene.rings[i];
      r.r += (r.maxR - r.r) * 0.18;
      r.life -= 0.046;
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * r.life;
      ctx.beginPath(); ctx.arc(r.xFrac * w, r.yFrac * h, r.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      if (r.life <= 0) scene.rings.splice(i, 1);
    }

    for (let i = scene.particles.length - 1; i >= 0; i--) {
      const p = scene.particles[i];
      p.xOff += p.dx; p.yOff += p.dy; p.dy += 0.13; p.life -= p.decay;
      if (p.life <= 0) { scene.particles.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.xFrac * w + p.xOff, p.yFrac * h + p.yOff, p.r * p.life, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    for (let i = scene.floats.length - 1; i >= 0; i--) {
      const f = scene.floats[i];
      f.yOff += f.vy; f.vy *= 0.94; f.life -= 0.02;
      if (f.life <= 0) { scene.floats.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life * 1.4);
      ctx.font = '800 ' + f.size + 'px "Noto Serif SC", "Plus Jakarta Sans", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.xFrac * w, f.yFrac * h + f.yOff);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.xFrac * w, f.yFrac * h + f.yOff);
      ctx.restore();
    }

    if (scene.vignetteCrimson > 0.01) {
      ctx.fillStyle = 'rgba(214, 73, 51, ' + (scene.vignetteCrimson * 0.22) + ')';
      ctx.fillRect(0, 0, w, h);
      scene.vignetteCrimson *= 0.88;
    }
    if (scene.goldFlash > 0.01) {
      ctx.fillStyle = 'rgba(235, 185, 68, ' + (scene.goldFlash * 0.26) + ')';
      ctx.fillRect(0, 0, w, h);
      scene.goldFlash *= 0.9;
    }

    scene.heroLunge *= 0.82; scene.enemyLunge *= 0.82;
    scene.heroFlash *= 0.82; scene.enemyFlash *= 0.82;
    ctx.restore();
    t++;
  }

  function loop() { renderFrame(); rafId = requestAnimationFrame(loop); }

  global.SpireArena = {
    attach: attach, detach: detach, syncState: syncState,
    triggerPlayerStrike: triggerPlayerStrike, triggerDirectSpell: triggerDirectSpell,
    triggerEnemyStrike: triggerEnemyStrike, triggerCardSpell: triggerCardSpell,
    triggerShieldBreak: triggerShieldBreak, triggerHeal: triggerHeal,
    triggerXpGain: triggerXpGain, triggerBreakthrough: triggerBreakthrough
  };
})(window);
