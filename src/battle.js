// Real-time Canvas 2D Battle Engine with auto-battle, manual skills, tap-slash, and boss waves
window.BattleEngine = (() => {
  const D = window.GAME_DATA;
  const S = window.GameState;
  const A = window.GameAudio;

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTime = 0;

  let mode = "farm"; // "farm" or "boss"
  let wave = 1;
  let combo = 0;
  let comboTimer = 0;
  let bossTimer = 30.0;
  let bossPausedForContinue = false;

  let heroes = [];
  let enemies = [];
  let particles = [];
  let floatingTexts = [];
  let slashes = [];
  let stars = [];

  let onHooks = {
    onUiSync: () => {},
    onBossDefeatPrompt: () => {},
    onStageClear: () => {},
  };

  function init(canvasEl, hooks) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d");
    onHooks = { ...onHooks, ...hooks };

    stars = Array.from({ length: 42 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * (canvas.height * 0.65),
      r: Math.random() * 1.8 + 0.5,
      twinkle: Math.random() * Math.PI * 2,
    }));

    syncPartyEntities(true);
    spawnWave();

    canvas.addEventListener("pointerdown", handleTapAttack);
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function syncPartyEntities(fullHeal = false) {
    const st = S.get();
    const prevMap = new Map(heroes.map((h) => [h.id, h]));
    const activeIds = st.party.filter(Boolean);
    const positions = [
      { x: 115, y: 235 },
      { x: 175, y: 280 },
      { x: 95, y: 315 },
      { x: 155, y: 205 },
    ];

    heroes = activeIds.map((id, idx) => {
      const stats = S.getCharStats(id);
      const prev = prevMap.get(id);
      const hpRatio = prev && prev.maxHp > 0 ? prev.hp / prev.maxHp : 1;
      const pos = positions[idx] || { x: 120, y: 260 };
      return {
        ...stats,
        x: pos.x,
        y: pos.y,
        homeX: pos.x,
        homeY: pos.y,
        hp: fullHeal ? stats.maxHp : Math.max(1, Math.round(stats.maxHp * hpRatio)),
        sp: prev ? prev.sp : 35,
        attackCd: Math.random() * 0.6,
        lunge: 0,
        hurtFlash: 0,
      };
    });
  }

  function currentStage() {
    const st = S.get();
    return D.STAGES[st.stageIdx] || D.STAGES[0];
  }

  function spawnWave() {
    const stage = currentStage();
    enemies = [];
    if (mode === "boss") {
      const b = stage.boss;
      bossTimer = 30.0;
      bossPausedForContinue = false;
      enemies.push({
        isBoss: true,
        name: b.name,
        emoji: b.emoji,
        hp: b.hp,
        maxHp: b.hp,
        atk: b.atk,
        gold: b.gold,
        gemReward: b.gemReward,
        x: 565,
        y: 255,
        homeX: 565,
        homeY: 255,
        attackCd: 1.4,
        lunge: 0,
        hurtFlash: 0,
        radius: 44,
      });
    } else {
      const count = 2 + Math.min(2, Math.floor(wave / 2));
      const spots = [
        { x: 520, y: 225 },
        { x: 600, y: 270 },
        { x: 540, y: 318 },
        { x: 640, y: 215 },
      ];
      for (let i = 0; i < count; i++) {
        const tmpl = stage.enemyPool[Math.floor(Math.random() * stage.enemyPool.length)];
        const scale = 1 + (wave - 1) * 0.12;
        const maxHp = Math.round(tmpl.hp * scale);
        const pos = spots[i];
        enemies.push({
          isBoss: false,
          name: tmpl.name,
          emoji: tmpl.emoji,
          hp: maxHp,
          maxHp,
          atk: Math.round(tmpl.atk * scale),
          gold: Math.round(tmpl.gold * scale),
          x: pos.x,
          y: pos.y,
          homeX: pos.x,
          homeY: pos.y,
          attackCd: 1.0 + Math.random() * 0.9,
          lunge: 0,
          hurtFlash: 0,
          radius: 28,
        });
      }
    }
    onHooks.onUiSync();
  }

  function startBossChallenge() {
    const st = S.get();
    if (st.stamina < 10) {
      return { ok: false, reason: "no_stamina" };
    }
    st.stamina -= 10;
    S.save();
    mode = "boss";
    syncPartyEntities(true);
    spawnWave();
    return { ok: true };
  }

  function reviveInBossWithGems() {
    heroes.forEach((h) => {
      h.hp = h.maxHp;
      h.sp = 100;
    });
    bossTimer = 25.0;
    bossPausedForContinue = false;
    addFloatText(200, 180, "💎 復活＆SP全快！", "#38e8ff", 18);
    spawnParticles(160, 250, "#38e8ff", 24);
  }

  function cancelBossToFarm() {
    mode = "farm";
    wave = 1;
    bossPausedForContinue = false;
    syncPartyEntities(true);
    spawnWave();
  }

  function changeStage(newIdx) {
    const st = S.get();
    if (newIdx < 0 || newIdx >= D.STAGES.length || newIdx > st.highestStageIdx) return false;
    st.stageIdx = newIdx;
    S.save();
    mode = "farm";
    wave = 1;
    syncPartyEntities(true);
    spawnWave();
    return true;
  }

  function handleTapAttack(e) {
    if (bossPausedForContinue) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const tx = (e.clientX - rect.left) * scaleX;
    const ty = (e.clientY - rect.top) * scaleY;

    const aliveEnemies = enemies.filter((en) => en.hp > 0);
    if (!aliveEnemies.length) return;

    // Pick closest enemy to tap
    let target = aliveEnemies[0];
    let bestD = Infinity;
    for (const en of aliveEnemies) {
      const d = Math.hypot(en.x - tx, en.y - ty);
      if (d < bestD) {
        bestD = d;
        target = en;
      }
    }

    combo += 1;
    comboTimer = 2.5;
    const baseTapDmg = Math.max(18, Math.round(S.getPartyPower() * 0.085));
    const isCrit = Math.random() < 0.22;
    const dmg = Math.round(baseTapDmg * (isCrit ? 1.8 : 1) * (1 + Math.min(0.5, combo * 0.02)));

    slashes.push({
      x: target.x + (Math.random() - 0.5) * 20,
      y: target.y + (Math.random() - 0.5) * 20,
      angle: (Math.random() - 0.5) * 1.4,
      life: 0.22,
      maxLife: 0.22,
      color: isCrit ? "#ffcc4d" : "#38e8ff",
    });

    damageEnemy(target, dmg, isCrit);
    if (isCrit) A.crit();
    else A.hit();
  }

  function triggerHeroSkill(heroId) {
    if (bossPausedForContinue) return false;
    const hero = heroes.find((h) => h.id === heroId);
    if (!hero || hero.hp <= 0 || hero.sp < 100) return false;
    const aliveEnemies = enemies.filter((e) => e.hp > 0);
    if (!aliveEnemies.length) return false;

    hero.sp = 0;
    hero.lunge = 1;
    A.skill();
    addFloatText(hero.x, hero.y - 38, `✨ ${hero.skillName}!`, hero.color, 15);
    spawnParticles(hero.x, hero.y, hero.color, 16);

    const dmg = Math.round(hero.atk * hero.skillMult);
    if (hero.skillType === "aoe" || hero.skillType === "aoe_buff") {
      aliveEnemies.forEach((en) => damageEnemy(en, dmg, true));
      if (hero.skillType === "aoe_buff") {
        heroes.forEach((h) => {
          if (h.hp > 0) h.sp = Math.min(100, h.sp + 20);
        });
      }
    } else if (hero.skillType === "heal_aoe") {
      heroes.forEach((h) => {
        if (h.hp > 0) {
          const heal = Math.round(h.maxHp * 0.35);
          h.hp = Math.min(h.maxHp, h.hp + heal);
          addFloatText(h.x, h.y - 24, `+${heal}`, "#34d399", 14);
        }
      });
      aliveEnemies.forEach((en) => damageEnemy(en, dmg, false));
    } else {
      const target = aliveEnemies[0];
      damageEnemy(target, dmg, hero.skillType === "crit_nuke");
    }
    return true;
  }

  function damageEnemy(enemy, amount, isCrit) {
    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.hurtFlash = 0.16;
    addFloatText(
      enemy.x + (Math.random() - 0.5) * 26,
      enemy.y - 26,
      isCrit ? `💥 ${amount.toLocaleString()}` : `${amount.toLocaleString()}`,
      isCrit ? "#ffcc4d" : "#ffffff",
      isCrit ? 18 : 14
    );
    spawnParticles(enemy.x, enemy.y, isCrit ? "#ffcc4d" : "#fb7185", isCrit ? 10 : 5);

    if (enemy.hp <= 0) {
      handleEnemyDefeated(enemy);
    }
  }

  function handleEnemyDefeated(enemy) {
    const st = S.get();
    const vipBonus = 1 + S.getVipTier().goldBonus / 100;
    const goldGain = Math.round(enemy.gold * vipBonus);
    st.gold += goldGain;
    st.stats.kills += 1;
    addFloatText(enemy.x, enemy.y - 45, `+${goldGain}G`, "#fbbf24", 13);

    if (enemy.isBoss) {
      st.stats.bossKills += 1;
      const stage = currentStage();
      st.freeGems += enemy.gemReward;
      const unlockedNext = st.stageIdx === st.highestStageIdx && st.highestStageIdx < D.STAGES.length - 1;
      if (unlockedNext) st.highestStageIdx += 1;
      S.save();
      A.levelUp();
      mode = "farm";
      wave = 1;
      onHooks.onStageClear(stage, enemy.gemReward, unlockedNext);
      syncPartyEntities(true);
      spawnWave();
    } else {
      S.save();
    }
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 120;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        r: 2 + Math.random() * 3,
      });
    }
  }

  function addFloatText(x, y, text, color, size = 14) {
    floatingTexts.push({ x, y, text, color, size, life: 0.85, maxLife: 0.85 });
  }

  function update(dt) {
    const st = S.get();
    const speedMult = st.battleSpeed || 1;
    const simDt = dt * speedMult;

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    if (bossPausedForContinue) return;

    // Boss timer
    if (mode === "boss") {
      bossTimer -= simDt;
      if (bossTimer <= 0) {
        bossTimer = 0;
        bossPausedForContinue = true;
        onHooks.onBossDefeatPrompt("時間切れ！あと少しで倒せそうでした！");
        return;
      }
    }

    const aliveHeroes = heroes.filter((h) => h.hp > 0);
    const aliveEnemies = enemies.filter((e) => e.hp > 0);

    // Check party wipe
    if (aliveHeroes.length === 0) {
      if (mode === "boss") {
        bossPausedForContinue = true;
        onHooks.onBossDefeatPrompt("パーティが全滅しました…");
        return;
      } else {
        // Farm mode auto-recovers smoothly on wave 1
        wave = 1;
        syncPartyEntities(true);
        spawnWave();
        return;
      }
    }

    // Check wave clear (non-boss)
    if (aliveEnemies.length === 0 && mode === "farm") {
      wave = wave >= 5 ? 1 : wave + 1;
      heroes.forEach((h) => {
        h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.15));
      });
      spawnWave();
      return;
    }

    // Hero auto-attacks & skills
    for (const h of aliveHeroes) {
      h.lunge = Math.max(0, h.lunge - dt * 5);
      h.hurtFlash = Math.max(0, h.hurtFlash - dt);
      h.x = h.homeX + Math.sin(h.lunge * Math.PI) * 28;

      if (st.autoSkill && h.sp >= 100 && aliveEnemies.length > 0) {
        triggerHeroSkill(h.id);
      }

      h.attackCd -= simDt;
      if (h.attackCd <= 0 && aliveEnemies.length > 0) {
        h.attackCd = 1.05;
        h.lunge = 1;
        h.sp = Math.min(100, h.sp + 22);
        const target = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
        const isCrit = Math.random() < 0.18;
        const dmg = Math.round(h.atk * (isCrit ? 1.6 : 1.0) * (0.92 + Math.random() * 0.16));
        damageEnemy(target, dmg, isCrit);
      }
    }

    // Enemy attacks
    for (const en of aliveEnemies) {
      en.lunge = Math.max(0, en.lunge - dt * 5);
      en.hurtFlash = Math.max(0, en.hurtFlash - dt);
      en.x = en.homeX - Math.sin(en.lunge * Math.PI) * 24;

      en.attackCd -= simDt;
      if (en.attackCd <= 0 && aliveHeroes.length > 0) {
        en.attackCd = en.isBoss ? 1.5 : 1.8;
        en.lunge = 1;
        const target = aliveHeroes[Math.floor(Math.random() * aliveHeroes.length)];
        const dmg = Math.max(1, Math.round(en.atk * (0.9 + Math.random() * 0.2)));
        target.hp = Math.max(0, target.hp - dmg);
        target.hurtFlash = 0.15;
        addFloatText(target.x, target.y - 24, `-${dmg}`, "#fb7185", 13);
      }
    }

    // Particles & floating texts
    particles = particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0;
    });

    floatingTexts = floatingTexts.filter((f) => {
      f.y -= 32 * dt;
      f.life -= dt;
      return f.life > 0;
    });

    slashes = slashes.filter((s) => {
      s.life -= dt;
      return s.life > 0;
    });
  }

  function render(now) {
    const stage = currentStage();
    const w = canvas.width;
    const h = canvas.height;

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, stage.bgTop);
    skyGrad.addColorStop(1, stage.bgBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Stars
    for (const s of stars) {
      const alpha = 0.35 + 0.5 * Math.sin(now * 0.002 + s.twinkle);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground
    ctx.fillStyle = stage.groundColor;
    ctx.beginPath();
    ctx.ellipse(w / 2, h + 30, w * 0.72, 165, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw Heroes
    for (const hero of heroes) {
      if (hero.hp <= 0) continue;
      ctx.save();
      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.ellipse(hero.x, hero.y + 24, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Aura circle
      ctx.strokeStyle = hero.sp >= 100 ? "#ffcc4d" : hero.color;
      ctx.lineWidth = hero.sp >= 100 ? 3 : 2;
      ctx.beginPath();
      ctx.arc(hero.x, hero.y, 24, 0, Math.PI * 2);
      ctx.fillStyle = hero.hurtFlash > 0 ? "rgba(251, 113, 133, 0.55)" : "rgba(18, 24, 46, 0.85)";
      ctx.fill();
      ctx.stroke();

      ctx.font = "28px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hero.emoji, hero.x, hero.y + 1);

      // HP bar
      const bw = 46;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(hero.x - bw / 2, hero.y - 34, bw, 6);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(hero.x - bw / 2, hero.y - 34, bw * (hero.hp / hero.maxHp), 6);
      ctx.restore();
    }

    // Draw Enemies
    for (const en of enemies) {
      if (en.hp <= 0) continue;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.ellipse(en.x, en.y + en.radius * 0.85, en.radius * 0.85, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(en.x, en.y, en.radius, 0, Math.PI * 2);
      ctx.fillStyle = en.hurtFlash > 0 ? "rgba(255,255,255,0.75)" : en.isBoss ? "rgba(95, 16, 42, 0.88)" : "rgba(35, 22, 48, 0.85)";
      ctx.fill();
      ctx.strokeStyle = en.isBoss ? "#fb7185" : "#a78bfa";
      ctx.lineWidth = en.isBoss ? 3 : 2;
      ctx.stroke();

      ctx.font = `${en.isBoss ? 48 : 30}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(en.emoji, en.x, en.y + 2);

      if (!en.isBoss) {
        const bw = 50;
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(en.x - bw / 2, en.y - en.radius - 12, bw, 6);
        ctx.fillStyle = "#fb7185";
        ctx.fillRect(en.x - bw / 2, en.y - en.radius - 12, bw * (en.hp / en.maxHp), 6);
      }
      ctx.restore();
    }

    // Tap Slashes
    for (const s of slashes) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = s.life / s.maxLife;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-42, 0);
      ctx.lineTo(42, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating damage / heal texts
    for (const f of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = `900 ${f.size}px sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  let uiSyncCounter = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render(now);

    uiSyncCounter += dt;
    if (uiSyncCounter >= 0.1) {
      uiSyncCounter = 0;
      onHooks.onUiSync();
    }
    rafId = requestAnimationFrame(loop);
  }

  return {
    init,
    syncPartyEntities,
    startBossChallenge,
    reviveInBossWithGems,
    cancelBossToFarm,
    changeStage,
    triggerHeroSkill,
    getSnapshot: () => ({
      mode,
      wave,
      combo,
      bossTimer,
      boss: enemies.find((e) => e.isBoss) || null,
      heroes,
    }),
  };
})();
