// Persistent game state, currencies, gacha odds, VIP, battle pass, and upgrades
window.GameState = (() => {
  const STORAGE_KEY = "starfall_chronicle_save_v1";
  const D = window.GAME_DATA;

  function defaultState() {
    return {
      freeGems: 3000, // Start with enough for a 10-pull right away!
      paidGems: 0,
      gold: 2000,
      ssrTickets: 0,
      stamina: 60,
      lastStaminaTs: Date.now(),
      totalSpentYen: 0,
      firstDoubleUsed: {}, // gemPackId -> true
      purchasedOnce: {}, // packId -> true
      fulfilledSessions: {}, // Stripe cs_test_... -> true (prevents duplicate fulfillment on reload)
      monthlyPassActive: false,
      monthlyPassClaimedDay: "",
      dailyBonusClaimedDay: "",
      dailyPaidPullDay: "",
      paidSsrBannerCount: 0,
      pityPoints: 0,
      pullHistory: [],
      ownedChars: {
        leo: { lv: 1, lb: 0 },
        mimi: { lv: 1, lb: 0 },
      },
      party: ["leo", "mimi", null, null],
      stageIdx: 0,
      highestStageIdx: 0,
      battleSpeed: 1,
      autoSkill: true,
      passPremium: false,
      passExp: 0,
      claimedPassFree: {},
      claimedPassPrem: {},
      stats: {
        kills: 0,
        pulls: 0,
        bossKills: 0,
        upgrades: 0,
        purchases: 0,
      },
      claimedMissions: {},
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch {
      return defaultState();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  }

  function getVipTier() {
    let current = D.VIP_TIERS[0];
    for (const tier of D.VIP_TIERS) {
      if (state.totalSpentYen >= tier.minYen) current = tier;
    }
    return current;
  }

  function getMaxStamina() {
    return 60 + getVipTier().maxStaminaBonus;
  }

  function hasSpeed3x() {
    return state.monthlyPassActive || getVipTier().speed3x;
  }

  function tickStaminaRegen() {
    const maxS = getMaxStamina();
    const now = Date.now();
    if (state.stamina >= maxS) {
      state.lastStaminaTs = now;
      return false;
    }
    // 1 stamina every 15 seconds so players don't get stuck waiting
    const intervalMs = 15000;
    const elapsed = now - state.lastStaminaTs;
    if (elapsed >= intervalMs) {
      const gained = Math.floor(elapsed / intervalMs);
      state.stamina = Math.min(maxS, state.stamina + gained);
      state.lastStaminaTs += gained * intervalMs;
      save();
      return true;
    }
    return false;
  }

  function getCharDef(id) {
    return D.CHARACTERS.find((c) => c.id === id);
  }

  function getCharStats(id) {
    const def = getCharDef(id);
    const own = state.ownedChars[id];
    if (!def || !own) return null;
    const lvScale = 1 + (own.lv - 1) * 0.14;
    const lbScale = 1 + own.lb * 0.25;
    const atk = Math.round(def.baseAtk * lvScale * lbScale);
    const maxHp = Math.round(def.baseHp * lvScale * lbScale);
    return {
      ...def,
      lv: own.lv,
      lb: own.lb,
      atk,
      maxHp,
      power: atk * 3 + Math.round(maxHp * 0.5),
    };
  }

  function getPartyPower() {
    return state.party.reduce((sum, id) => {
      if (!id) return sum;
      const st = getCharStats(id);
      return sum + (st ? st.power : 0);
    }, 0);
  }

  function totalGems() {
    return state.freeGems + state.paidGems;
  }

  // Spend free gems first, then paid gems
  function spendAnyGems(amount) {
    if (totalGems() < amount) return false;
    if (state.freeGems >= amount) {
      state.freeGems -= amount;
    } else {
      const rem = amount - state.freeGems;
      state.freeGems = 0;
      state.paidGems -= rem;
    }
    save();
    return true;
  }

  function spendPaidGems(amount) {
    if (state.paidGems < amount) return false;
    state.paidGems -= amount;
    save();
    return true;
  }

  function rollRarity(rates, minRarity = "R") {
    const order = D.RARITY_ORDER;
    let r = Math.random();
    let picked = "R";
    if (r < rates.UR) picked = "UR";
    else if (r < rates.UR + rates.SSR) picked = "SSR";
    else if (r < rates.UR + rates.SSR + rates.SR) picked = "SR";
    if (order[picked] < order[minRarity]) return minRarity;
    return picked;
  }

  function pickCharByRarity(rarity, featuredId) {
    const pool = D.CHARACTERS.filter((c) => c.rarity === rarity);
    if (featuredId) {
      const feat = pool.find((c) => c.id === featuredId);
      if (feat && Math.random() < 0.65) return feat;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function grantCharacter(charDef) {
    const existing = state.ownedChars[charDef.id];
    let isNew = false;
    let lbUp = false;
    let bonusGold = 0;
    if (!existing) {
      state.ownedChars[charDef.id] = { lv: 1, lb: 0 };
      isNew = true;
      // Auto-fill empty party slot
      const emptyIdx = state.party.indexOf(null);
      if (emptyIdx !== -1) state.party[emptyIdx] = charDef.id;
    } else if (existing.lb < 5) {
      existing.lb += 1;
      lbUp = true;
    } else {
      bonusGold = 1500;
      state.gold += bonusGold;
    }
    return { char: charDef, isNew, lbUp, bonusGold };
  }

  function performGacha({ bannerId, count, costType }) {
    const banner = D.GACHA_BANNERS[bannerId];
    if (!banner) return { error: "バナーが見つかりません" };

    if (costType === "daily_paid") {
      if (state.dailyPaidPullDay === todayKey()) return { error: "本日の有償60ジェム単発は引き済みです" };
      if (!spendPaidGems(60)) return { error: "有償スタージェムが不足しています" };
      state.dailyPaidPullDay = todayKey();
    } else if (costType === "paid_ssr_10") {
      if (state.paidSsrBannerCount >= 3) return { error: "この有償限定召喚は上限（3回）に達しました" };
      if (!spendPaidGems(3000)) return { error: "有償スタージェムが3,000個必要です" };
      state.paidSsrBannerCount += 1;
    } else if (costType === "ticket") {
      if (state.ssrTickets < 1) return { error: "SSR確定チケットがありません" };
      state.ssrTickets -= 1;
    } else {
      const gemCost = count === 10 ? 2700 : 300;
      if (!spendAnyGems(gemCost)) return { error: "スタージェムが不足しています" };
    }

    const results = [];
    for (let i = 0; i < count; i++) {
      let minR = "R";
      if (costType === "ticket") minR = "SSR";
      else if (bannerId === "paid_ssr" && i === count - 1) minR = "SSR";
      else if (count === 10 && i === count - 1) minR = "SR";

      const rarity = rollRarity(banner.rates, minR);
      const charDef = pickCharByRarity(rarity, banner.featuredId);
      const outcome = grantCharacter(charDef);
      results.push(outcome);
      state.pullHistory.unshift({
        name: charDef.name,
        rarity: charDef.rarity,
        emoji: charDef.emoji,
        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
      });
    }
    if (state.pullHistory.length > 50) state.pullHistory.length = 50;

    state.pityPoints += count;
    state.stats.pulls += count;
    save();
    return { results };
  }

  function exchangePity() {
    if (state.pityPoints < 100) return null;
    state.pityPoints -= 100;
    const feat = getCharDef("astraia");
    const outcome = grantCharacter(feat);
    save();
    return outcome;
  }

  function upgradeChar(id) {
    const own = state.ownedChars[id];
    if (!own) return { ok: false, msg: "未所持" };
    const cost = 200 + (own.lv - 1) * 160;
    if (state.gold < cost) return { ok: false, msg: `ゴールドが不足しています（必要: ${cost.toLocaleString()}G）` };
    state.gold -= cost;
    own.lv += 1;
    state.stats.upgrades += 1;
    save();
    return { ok: true, lv: own.lv, cost };
  }

  function autoEquipStrongest() {
    const ownedIds = Object.keys(state.ownedChars);
    ownedIds.sort((a, b) => getCharStats(b).power - getCharStats(a).power);
    state.party = [
      ownedIds[0] || null,
      ownedIds[1] || null,
      ownedIds[2] || null,
      ownedIds[3] || null,
    ];
    save();
  }

  function togglePartyMember(id) {
    const idx = state.party.indexOf(id);
    if (idx !== -1) {
      const activeCount = state.party.filter(Boolean).length;
      if (activeCount <= 1) return false;
      state.party[idx] = null;
      save();
      return true;
    }
    const emptyIdx = state.party.indexOf(null);
    if (emptyIdx !== -1) {
      state.party[emptyIdx] = id;
    } else {
      state.party[3] = id;
    }
    save();
    return true;
  }

  function getPassLevel() {
    return Math.min(D.PASS_TIERS.length, Math.floor(state.passExp / 100) + 1);
  }

  return {
    get: () => state,
    save,
    resetAll: () => {
      state = defaultState();
      save();
    },
    todayKey,
    getVipTier,
    getMaxStamina,
    hasSpeed3x,
    tickStaminaRegen,
    getCharDef,
    getCharStats,
    getPartyPower,
    totalGems,
    spendAnyGems,
    spendPaidGems,
    performGacha,
    exchangePity,
    upgradeChar,
    autoEquipStrongest,
    togglePartyMember,
    getPassLevel,
  };
})();
