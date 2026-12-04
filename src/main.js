(() => {
  const D = window.GAME_DATA;
  const S = window.GameState;
  const A = window.GameAudio;
  const B = window.BattleEngine;

  let activeTab = "gacha";
  let activeBanner = "pickup";
  let activePassSub = "tiers";

  const $ = (id) => document.getElementById(id);

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    $("toast-container").appendChild(el);
    setTimeout(() => el.remove(), 3100);
  }

  function openModal(html) {
    $("modal-box").innerHTML = html;
    $("modal-overlay").classList.remove("hidden");
  }

  function closeModal() {
    $("modal-overlay").classList.add("hidden");
    $("modal-box").innerHTML = "";
  }

  $("modal-overlay").addEventListener("click", (e) => {
    if (e.target === $("modal-overlay")) closeModal();
  });

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-pane").forEach((pane) => {
      pane.classList.toggle("active", pane.id === `tab-${tabName}`);
    });
    renderActiveTab();
  }

  // ==================== HEADER & HUD SYNC ====================
  function syncHeaderAndHud() {
    const st = S.get();
    const vip = S.getVipTier();
    const maxS = S.getMaxStamina();
    const stage = D.STAGES[st.stageIdx];
    const snap = B.getSnapshot();

    $("vip-level-text").textContent = `VIP ${vip.level}`;
    $("stamina-text").textContent = `${st.stamina} / ${maxS}`;
    $("gold-text").textContent = st.gold.toLocaleString();
    $("free-gems-text").textContent = st.freeGems.toLocaleString();
    $("paid-gems-text").textContent = st.paidGems.toLocaleString();
    $("total-spent-text").textContent = `¥${st.totalSpentYen.toLocaleString()}`;

    const dailyAvailable =
      st.dailyBonusClaimedDay !== S.todayKey() ||
      (st.monthlyPassActive && st.monthlyPassClaimedDay !== S.todayKey());
    $("daily-dot").classList.toggle("hidden", !dailyAvailable);

    $("stage-badge").textContent = `STAGE ${stage.id}`;
    $("stage-name").textContent = stage.name;
    $("btn-prev-stage").disabled = st.stageIdx <= 0;
    $("btn-next-stage").disabled = st.stageIdx >= st.highestStageIdx;

    $("total-power-text").textContent = S.getPartyPower().toLocaleString();
    $("wave-text").textContent = snap.mode === "boss" ? "BOSS!" : `${snap.wave}/5`;
    $("combo-text").textContent = snap.combo;

    $("btn-speed-toggle").textContent = `⏩ ${st.battleSpeed}x`;
    $("btn-auto-skill").textContent = `🤖 スキルAUTO: ${st.autoSkill ? "ON" : "OFF"}`;
    $("btn-auto-skill").classList.toggle("active", st.autoSkill);

    if (snap.mode === "boss" && snap.boss) {
      $("boss-overlay").classList.remove("hidden");
      $("boss-name-label").textContent = `⚠️ BOSS: ${snap.boss.name}`;
      $("boss-timer-label").textContent = `⏱ ${snap.bossTimer.toFixed(1)}s`;
      $("boss-hp-fill").style.width = `${Math.max(0, (snap.boss.hp / snap.boss.maxHp) * 100)}%`;
    } else {
      $("boss-overlay").classList.add("hidden");
    }

    renderSkillBar(snap.heroes);
    updatePassNotifDot();
  }

  function renderSkillBar(battleHeroes) {
    const st = S.get();
    const container = $("party-skill-slots");
    container.innerHTML = st.party
      .map((id) => {
        if (!id) return `<div class="skill-slot empty">空き枠</div>`;
        const h = battleHeroes.find((bh) => bh.id === id) || S.getCharStats(id);
        const sp = Math.floor(h.sp || 0);
        const ready = sp >= 100;
        return `
          <div class="skill-slot ${ready ? "ready" : ""}" data-skill-hero="${id}">
            <div class="skill-slot-top">
              <span>${h.emoji} ${h.name.split(" ").pop()}</span>
              <span>${ready ? "⚡READY" : `${sp}%`}</span>
            </div>
            <div class="skill-slot-sub">${h.skillName}</div>
            <div class="sp-track"><div class="sp-fill" style="width:${Math.min(100, sp)}%"></div></div>
          </div>
        `;
      })
      .join("");

    container.querySelectorAll("[data-skill-hero]").forEach((el) => {
      el.addEventListener("click", () => {
        const triggered = B.triggerHeroSkill(el.dataset.skillHero);
        if (!triggered) toast("SPが100%溜まると発動できます");
      });
    });
  }

  // ==================== TAB 1: GACHA ====================
  function renderGachaTab() {
    const st = S.get();
    const banner = D.GACHA_BANNERS[activeBanner];
    const feat = S.getCharDef(banner.featuredId);

    document.querySelectorAll(".banner-pill").forEach((el) => {
      el.classList.toggle("active", el.dataset.banner === activeBanner);
    });

    $("gacha-banner-card").innerHTML = `
      <span class="gacha-hero-badge">${banner.badge}</span>
      <div class="gacha-hero-title">${banner.name}</div>
      <div class="gacha-hero-desc">${banner.desc}</div>
      <div class="gacha-featured-row">
        <div class="featured-avatar">${feat.emoji}</div>
        <div>
          <div style="font-size:13px;font-weight:800;">
            <span class="rarity-tag rarity-${feat.rarity}">${feat.rarity}</span> ${feat.name}
          </div>
          <div style="font-size:11px;color:#cdd8ff;margin-top:2px;">必殺: ${feat.skillName} — ${feat.skillDesc}</div>
        </div>
      </div>
    `;

    $("pity-count-text").textContent = st.pityPoints;
    $("pity-bar-fill").style.width = `${Math.min(100, st.pityPoints)}%`;
    $("btn-pity-exchange").disabled = st.pityPoints < 100;

    const actions = $("gacha-actions");
    if (activeBanner === "pickup") {
      const dailyDone = st.dailyPaidPullDay === S.todayKey();
      actions.innerHTML = `
        <button class="pull-btn pull-single" id="btn-pull-1">
          <span>✨ 1回召喚</span>
          <small>💠/💎 300 ジェム</small>
        </button>
        <button class="pull-btn pull-ten" id="btn-pull-10">
          <span>🌟 10連召喚 (SR以上1体確定!)</span>
          <small>💠/💎 2,700 ジェム (10%OFF)</small>
        </button>
        <button class="pull-btn pull-daily-paid" id="btn-pull-daily" ${dailyDone ? "disabled" : ""}>
          <span>☀️ おはよう1日1回限定</span>
          <small>${dailyDone ? "本日引き済み" : "💎 有償ジェム 60個!"}</small>
        </button>
        <button class="pull-btn pull-ticket" id="btn-pull-ticket" ${st.ssrTickets < 1 ? "disabled" : ""}>
          <span>🎫 SSR確定召喚</span>
          <small>チケット 1枚消費 (所持: ${st.ssrTickets})</small>
        </button>
      `;
      $("btn-pull-1").onclick = () => executeGacha({ bannerId: "pickup", count: 1, costType: "normal" });
      $("btn-pull-10").onclick = () => executeGacha({ bannerId: "pickup", count: 10, costType: "normal" });
      $("btn-pull-daily").onclick = () => executeGacha({ bannerId: "pickup", count: 1, costType: "daily_paid" });
      $("btn-pull-ticket").onclick = () => executeGacha({ bannerId: "pickup", count: 1, costType: "ticket" });
    } else {
      const rem = Math.max(0, 3 - st.paidSsrBannerCount);
      actions.innerHTML = `
        <button class="pull-btn pull-paid-ssr" id="btn-pull-paid-ssr" ${rem <= 0 ? "disabled" : ""}>
          <span>💎 有償限定 SSR以上1体確定 10連召喚</span>
          <small>${rem > 0 ? `有償ジェム 3,000個（残り ${rem}/3 回）` : "上限に達しました"}</small>
        </button>
      `;
      $("btn-pull-paid-ssr").onclick = () =>
        executeGacha({ bannerId: "paid_ssr", count: 10, costType: "paid_ssr_10" });
    }

    $("pull-count-label").textContent = st.stats.pulls;
    $("ssr-ticket-text").textContent = st.ssrTickets;
  }

  function executeGacha(opts) {
    const res = S.performGacha(opts);
    if (res.error) {
      A.click();
      openModal(`
        <div class="modal-header">
          <div class="modal-title">💎 ジェムが不足しています</div>
          <button class="modal-close" id="m-close">✕</button>
        </div>
        <p style="font-size:13px;color:#cdd8ff;line-height:1.6;">
          ${res.error}。<br>
          課金ショップでジェムを補充（Stripe テスト決済）するか、ミッション／バトルパスで無償ジェムを集めましょう！
        </p>
        <div class="modal-actions">
          <button class="btn-secondary" id="m-cancel">閉じる</button>
          <button class="btn-primary" id="m-go-shop">💎 ショップへ行く</button>
        </div>
      `);
      $("m-close").onclick = closeModal;
      $("m-cancel").onclick = closeModal;
      $("m-go-shop").onclick = () => {
        closeModal();
        switchTab("shop");
      };
      return;
    }

    const hasHigh = res.results.some((r) => r.char.rarity === "UR" || r.char.rarity === "SSR");
    if (hasHigh) A.gachaRainbow();
    else A.gachaRoll();

    showGachaResultsModal(res.results);
    B.syncPartyEntities(false);
    syncHeaderAndHud();
    renderActiveTab();
  }

  function showGachaResultsModal(results) {
    const bestRarity = results.some((r) => r.char.rarity === "UR")
      ? "UR"
      : results.some((r) => r.char.rarity === "SSR")
      ? "SSR"
      : "SR";
    const headline =
      bestRarity === "UR"
        ? "🌈 奇跡の星界召喚！！ UR降臨！！"
        : bestRarity === "SSR"
        ? "✨ 虹色の輝き！！ SSRキャラクター出現！"
        : "🌟 召喚結果";

    const cardsHtml = results
      .map(
        (r, i) => `
        <div class="pull-result-card rarity-border-${r.char.rarity}" style="animation-delay:${i * 0.05}s">
          <div><span class="rarity-tag rarity-${r.char.rarity}">${r.char.rarity}</span></div>
          <div style="font-size:30px;margin:6px 0;">${r.char.emoji}</div>
          <div style="font-size:11px;font-weight:800;line-height:1.3;">${r.char.name.split(" ").pop()}</div>
          ${
            r.isNew
              ? `<span class="new-badge">NEW!</span>`
              : r.lbUp
              ? `<span class="dupe-badge">限界突破 +1</span>`
              : `<span class="dupe-badge">+${r.bonusGold}G</span>`
          }
        </div>
      `
      )
      .join("");

    openModal(`
      <div class="modal-header">
        <div class="modal-title">${headline}</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <div class="gacha-results-grid" style="${results.length === 1 ? "grid-template-columns:160px;justify-content:center;" : ""}">
        ${cardsHtml}
      </div>
      <div class="modal-actions">
        <button class="btn-primary" id="m-ok">確認する</button>
      </div>
    `);
    $("m-close").onclick = closeModal;
    $("m-ok").onclick = closeModal;
  }

  // ==================== TAB 2: SHOP (SIMULATED IAP) ====================
  function renderShopTab() {
    const st = S.get();
    const vip = S.getVipTier();
    const nextVip = D.VIP_TIERS.find((t) => t.level === vip.level + 1);

    $("shop-vip-rank").textContent = `VIP ${vip.level}（${vip.title}）`;
    $("shop-vip-next").textContent = nextVip
      ? `次のVIP ${nextVip.level} まであと ¥${(nextVip.minYen - st.totalSpentYen).toLocaleString()} のテスト決済で解放！`
      : "最高ランクVIPに到達しました！すべての特典が解放されています。";

    $("shop-packs-grid").innerHTML = D.SHOP_PACKS.map((p) => {
      const doneOnce = p.once && st.purchasedOnce[p.id];
      return `
        <div class="shop-card ${doneOnce ? "purchased-once" : ""}">
          <span class="shop-badge">${p.badge}</span>
          <div class="shop-card-head">
            <span class="shop-icon">${p.icon}</span>
            <div>
              <div class="shop-title">${p.name}</div>
              <div class="shop-desc">${p.desc}</div>
            </div>
          </div>
          <button class="buy-btn" data-buy-pack="${p.id}" ${doneOnce ? "disabled" : ""}>
            ${doneOnce ? "購入済み" : `¥${p.priceYen.toLocaleString()}（Stripe テスト決済）`}
          </button>
        </div>
      `;
    }).join("");

    $("shop-gems-grid").innerHTML = D.GEM_PACKS.map((g) => {
      const isFirst = !st.firstDoubleUsed[g.id];
      const paidGain = isFirst ? g.basePaid * 2 : g.basePaid;
      return `
        <div class="shop-card">
          ${isFirst ? `<span class="shop-badge bonus-2x">初回有償2倍!</span>` : ""}
          <div class="shop-card-head">
            <span class="shop-icon">${g.icon}</span>
            <div>
              <div class="shop-title">${g.name}</div>
              <div class="shop-desc">有償💎 ${paidGain.toLocaleString()} + おまけ無償💠 ${g.bonusFree.toLocaleString()}</div>
            </div>
          </div>
          <button class="buy-btn" data-buy-gem="${g.id}">
            ¥${g.priceYen.toLocaleString()}（Stripe テスト決済）
          </button>
        </div>
      `;
    }).join("");

    $("shop-items-grid").innerHTML = D.ITEM_EXCHANGE.map((it) => `
      <div class="shop-card">
        <div class="shop-card-head">
          <span class="shop-icon">${it.icon}</span>
          <div>
            <div class="shop-title">${it.name}</div>
            <div class="shop-desc">${it.desc}</div>
          </div>
        </div>
        <button class="buy-btn gem-spend" data-buy-item="${it.id}">
          💎/💠 ${it.costGems} ジェムで交換
        </button>
      </div>
    `).join("");

    $("shop-packs-grid").querySelectorAll("[data-buy-pack]").forEach((btn) => {
      btn.onclick = () => openStripeCheckout({ kind: "pack", id: btn.dataset.buyPack });
    });
    $("shop-gems-grid").querySelectorAll("[data-buy-gem]").forEach((btn) => {
      btn.onclick = () => openStripeCheckout({ kind: "gem", id: btn.dataset.buyGem });
    });
    $("shop-items-grid").querySelectorAll("[data-buy-item]").forEach((btn) => {
      btn.onclick = () => buyUtilityItem(btn.dataset.buyItem);
    });
  }

  function describeCatalogItem(kind, id) {
    const st = S.get();
    if (kind === "pack") {
      const p = D.SHOP_PACKS.find((x) => x.id === id);
      return p ? { title: p.name, desc: p.desc, priceYen: p.priceYen } : null;
    }
    if (kind === "gem") {
      const g = D.GEM_PACKS.find((x) => x.id === id);
      if (!g) return null;
      const isFirst = !st.firstDoubleUsed[g.id];
      return {
        title: g.name + (isFirst ? "（初回2倍適用！）" : ""),
        desc: `有償💎 ${(isFirst ? g.basePaid * 2 : g.basePaid).toLocaleString()} + 無償💠 ${g.bonusFree.toLocaleString()}`,
        priceYen: g.priceYen,
      };
    }
    if (kind === "pass") {
      return {
        title: "星屑バトルパス・プレミアム解放",
        desc: "全てのプレミアム報酬ライン（無償ジェム・SSR確定チケ・ゴールド）を即時アンロック！",
        priceYen: 1200,
      };
    }
    return null;
  }

  function openStripeCheckout({ kind, id }) {
    const info = describeCatalogItem(kind, id);
    if (!info) return;

    openModal(`
      <div class="modal-header">
        <div class="modal-title">💳 Stripe Checkout（テスト環境）</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <div class="sim-notice" style="margin-bottom:12px;">
        Stripe Checkout のテスト決済画面へ移動します。実請求は発生しません（テストカード <code>4242 4242 4242 4242</code> が使えます）。
      </div>
      <div class="checkout-summary">
        <div class="checkout-row"><span>商品名</span><strong>${info.title}</strong></div>
        <div class="checkout-row"><span>付与内容</span><span>${info.desc}</span></div>
        <div class="checkout-row"><span>決済方法</span><span>Stripe Checkout（テスト環境・price_data）</span></div>
        <div class="checkout-row checkout-total"><span>テスト決済金額</span><span>¥${info.priceYen.toLocaleString()}</span></div>
      </div>
      <div id="checkout-error-box" class="hidden" style="color:#fda4af;font-size:12px;margin-bottom:8px;line-height:1.5;"></div>
      <div class="modal-actions">
        <button class="btn-secondary" id="m-cancel">キャンセル</button>
        <button class="btn-primary" id="m-confirm-pay">💳 Stripe Checkout へ進む</button>
      </div>
    `);

    $("m-close").onclick = closeModal;
    $("m-cancel").onclick = closeModal;
    $("m-confirm-pay").onclick = async () => {
      const btn = $("m-confirm-pay");
      const errBox = $("checkout-error-box");
      btn.disabled = true;
      btn.textContent = "⏳ Stripe セッション作成中...";
      errBox.classList.add("hidden");

      try {
        const resp = await fetch("/api/create-checkout-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemId: id }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.url) {
          throw new Error(data.error || `サーバーエラー (${resp.status})`);
        }
        window.location.href = data.url;
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "💳 Stripe Checkout へ進む";
        errBox.textContent = `⚠️ ${err.message}`;
        errBox.classList.remove("hidden");
      }
    };
  }

  function grantPurchasedItem({ kind, id, priceYen, title }) {
    const st = S.get();
    const prevVip = S.getVipTier().level;

    if (kind === "pack") {
      const p = D.SHOP_PACKS.find((x) => x.id === id);
      if (p.once) st.purchasedOnce[p.id] = true;
      if (p.isMonthlyPass) {
        st.monthlyPassActive = true;
        st.battleSpeed = 3;
      }
      st.paidGems += p.paidGems || 0;
      st.freeGems += p.freeGems || 0;
      st.ssrTickets += p.ssrTickets || 0;
      st.gold += p.gold || 0;
      if (p.staminaPotions) {
        st.stamina = Math.min(S.getMaxStamina() + 60, st.stamina + p.staminaPotions * 20);
      }
    } else if (kind === "gem") {
      const g = D.GEM_PACKS.find((x) => x.id === id);
      const isFirst = !st.firstDoubleUsed[g.id];
      st.firstDoubleUsed[g.id] = true;
      st.paidGems += isFirst ? g.basePaid * 2 : g.basePaid;
      st.freeGems += g.bonusFree;
    } else if (kind === "pass") {
      st.passPremium = true;
    }

    st.totalSpentYen += priceYen;
    st.stats.purchases += 1;
    S.save();
    A.cashRegister();

    const newVip = S.getVipTier().level;
    toast(`✅ Stripe テスト決済完了！「${title}」を付与しました`);
    if (newVip > prevVip) {
      setTimeout(() => toast(`👑 VIPランクが VIP ${newVip} にアップしました！`), 450);
    }
    syncHeaderAndHud();
    renderActiveTab();
  }

  async function handleStripeCheckoutReturn() {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    const sessionId = params.get("session_id");
    if (!status) return;

    const cleanUrl = () => {
      window.history.replaceState({}, "", window.location.pathname);
    };

    if (status === "cancelled") {
      cleanUrl();
      toast("Stripe Checkout をキャンセルしました");
      return;
    }

    if (status === "success" && sessionId) {
      const st = S.get();
      if (!st.fulfilledSessions) st.fulfilledSessions = {};
      if (st.fulfilledSessions[sessionId]) {
        cleanUrl();
        return;
      }

      toast("⏳ Stripe 決済結果を確認中...");
      try {
        const resp = await fetch(
          `/api/verify-checkout?session_id=${encodeURIComponent(sessionId)}`
        );
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data.error || "決済確認に失敗しました");
        }
        if (!data.paid) {
          toast("まだ決済が完了していません");
          cleanUrl();
          return;
        }
        const info = describeCatalogItem(data.kind, data.itemId);
        if (!info) {
          toast("商品情報の特定に失敗しました");
          cleanUrl();
          return;
        }
        st.fulfilledSessions[sessionId] = true;
        grantPurchasedItem({
          kind: data.kind,
          id: data.itemId,
          priceYen: info.priceYen,
          title: info.title,
        });
      } catch (err) {
        toast(`⚠️ 決済確認エラー: ${err.message}`);
      } finally {
        cleanUrl();
      }
    }
  }

  function buyUtilityItem(itemId) {
    const it = D.ITEM_EXCHANGE.find((x) => x.id === itemId);
    if (!it) return;
    if (!S.spendAnyGems(it.costGems)) {
      toast("スタージェムが不足しています！");
      return;
    }
    const st = S.get();
    if (itemId === "buy_stamina") {
      st.stamina = Math.min(S.getMaxStamina() + 120, st.stamina + 60);
      toast("⚡ スタミナを+60回復しました！");
    } else if (itemId === "buy_gold") {
      st.gold += 10000;
      toast("🪙 10,000ゴールドを獲得しました！");
    }
    S.save();
    A.cashRegister();
    syncHeaderAndHud();
  }

  // ==================== TAB 3: PARTY & UPGRADE ====================
  function renderPartyTab() {
    const st = S.get();
    $("active-party-slots").innerHTML = st.party
      .map((id, idx) => {
        if (!id) return `<div class="party-card empty">空き枠 #${idx + 1}</div>`;
        const c = S.getCharStats(id);
        return `
          <div class="party-card" data-inspect-char="${id}">
            <span class="rarity-tag rarity-${c.rarity}">${c.rarity}</span>
            <div style="font-size:26px;margin:4px 0;">${c.emoji}</div>
            <div style="font-size:11px;font-weight:800;">${c.name.split(" ").pop()}</div>
            <div style="font-size:10px;color:#fbbf24;">Lv.${c.lv} ${c.lb > 0 ? `(+${c.lb})` : ""}</div>
          </div>
        `;
      })
      .join("");

    const ownedIds = Object.keys(st.ownedChars).sort((a, b) => {
      const ca = S.getCharStats(a);
      const cb = S.getCharStats(b);
      return D.RARITY_ORDER[cb.rarity] - D.RARITY_ORDER[ca.rarity] || cb.power - ca.power;
    });

    $("owned-char-count").textContent = ownedIds.length;
    $("roster-grid").innerHTML = ownedIds
      .map((id) => {
        const c = S.getCharStats(id);
        const inParty = st.party.includes(id);
        return `
          <div class="char-card ${inParty ? "in-party" : ""}" data-inspect-char="${id}">
            <div class="char-top">
              <span class="rarity-tag rarity-${c.rarity}">${c.rarity}</span>
              <span style="font-size:10px;color:${inParty ? "#ffcc4d" : "#98a4c7"};">${inParty ? "出撃中" : "待機"}</span>
            </div>
            <div class="char-emoji">${c.emoji}</div>
            <div class="char-name">${c.name.split(" ").pop()}</div>
            <div class="char-meta">Lv.${c.lv} ${c.lb > 0 ? `突破+${c.lb}` : ""} / 戦力 ${c.power}</div>
          </div>
        `;
      })
      .join("");

    document.querySelectorAll("[data-inspect-char]").forEach((el) => {
      el.onclick = () => openCharModal(el.dataset.inspectChar);
    });
  }

  function openCharModal(id) {
    const st = S.get();
    const c = S.getCharStats(id);
    if (!c) return;
    const inParty = st.party.includes(id);
    const upCost = 200 + (c.lv - 1) * 160;

    openModal(`
      <div class="modal-header">
        <div class="modal-title">${c.emoji} ${c.name}</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <div class="checkout-summary">
        <div class="checkout-row"><span>レアリティ / 役割</span><span><span class="rarity-tag rarity-${c.rarity}">${c.rarity}</span> ${c.role}</span></div>
        <div class="checkout-row"><span>レベル / 限界突破</span><strong>Lv.${c.lv} / +${c.lb}（最大+5）</strong></div>
        <div class="checkout-row"><span>攻撃力 / HP / 戦力</span><strong>ATK ${c.atk} / HP ${c.maxHp} / 戦力 ${c.power}</strong></div>
        <div class="checkout-row"><span>必殺技</span><span>${c.skillName}</span></div>
        <div style="font-size:11px;color:#98a4c7;margin-top:4px;">${c.skillDesc}</div>
      </div>
      <div class="modal-actions">
        <button class="btn-secondary" id="m-toggle-party">${inParty ? "パーティから外す" : "パーティに編成する"}</button>
        <button class="btn-primary" id="m-levelup">⬆️ レベルアップ (${upCost.toLocaleString()}G)</button>
      </div>
    `);

    $("m-close").onclick = closeModal;
    $("m-toggle-party").onclick = () => {
      if (!S.togglePartyMember(id)) {
        toast("パーティには最低1体必要です");
        return;
      }
      A.click();
      B.syncPartyEntities(false);
      closeModal();
      syncHeaderAndHud();
      renderPartyTab();
    };
    $("m-levelup").onclick = () => {
      const res = S.upgradeChar(id);
      if (!res.ok) {
        toast(res.msg);
        return;
      }
      A.levelUp();
      B.syncPartyEntities(false);
      syncHeaderAndHud();
      renderPartyTab();
      openCharModal(id);
    };
  }

  // ==================== TAB 4: BATTLE PASS & MISSIONS ====================
  function updatePassNotifDot() {
    const st = S.get();
    const lv = S.getPassLevel();
    const hasPassClaim = D.PASS_TIERS.some(
      (t) =>
        t.lv <= lv &&
        (!st.claimedPassFree[t.lv] || (st.passPremium && !st.claimedPassPrem[t.lv]))
    );
    const hasMissionClaim = D.MISSIONS.some(
      (m) => !st.claimedMissions[m.id] && (st.stats[m.stat] || 0) >= m.target
    );
    $("pass-dot").classList.toggle("hidden", !hasPassClaim && !hasMissionClaim);
  }

  function renderPassTab() {
    const st = S.get();
    const lv = S.getPassLevel();
    const expInLv = st.passExp % 100;

    $("pass-level-text").textContent = lv;
    $("pass-exp-fill").style.width = `${lv >= D.PASS_TIERS.length ? 100 : expInLv}%`;
    $("pass-exp-text").textContent = `${st.passExp} EXP`;
    $("btn-buy-pass").classList.toggle("hidden", st.passPremium);
    $("pass-unlocked-badge").classList.toggle("hidden", !st.passPremium);

    document.querySelectorAll(".pass-sub-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.sub === activePassSub);
    });
    $("pass-tiers-view").classList.toggle("hidden", activePassSub !== "tiers");
    $("pass-missions-view").classList.toggle("hidden", activePassSub !== "missions");

    $("pass-tiers-view").innerHTML = D.PASS_TIERS.map((t) => {
      const reached = lv >= t.lv;
      const freeClaimed = !!st.claimedPassFree[t.lv];
      const premClaimed = !!st.claimedPassPrem[t.lv];
      return `
        <div class="pass-tier-row">
          <div class="tier-lv">Lv.${t.lv}</div>
          <div class="reward-box">
            <span>無料: ${t.free.label}</span>
            <button class="btn-claim" data-claim-pass="free:${t.lv}" ${!reached || freeClaimed ? "disabled" : ""}>
              ${freeClaimed ? "済" : "受取"}
            </button>
          </div>
          <div class="reward-box premium-box">
            <span>👑 ${t.prem.label}</span>
            <button class="btn-claim" data-claim-pass="prem:${t.lv}" ${!reached || !st.passPremium || premClaimed ? "disabled" : ""}>
              ${premClaimed ? "済" : !st.passPremium ? "🔒" : "受取"}
            </button>
          </div>
        </div>
      `;
    }).join("");

    $("pass-missions-view").innerHTML = D.MISSIONS.map((m) => {
      const cur = Math.min(m.target, st.stats[m.stat] || 0);
      const done = cur >= m.target;
      const claimed = !!st.claimedMissions[m.id];
      return `
        <div class="mission-row">
          <div>
            <div style="font-size:13px;font-weight:700;">${m.label} (${cur}/${m.target})</div>
            <div style="font-size:11px;color:#98a4c7;">報酬: 💠 ${m.gemReward}ジェム ＋ パスEXP ${m.passExp}</div>
          </div>
          <button class="btn-claim" data-claim-mission="${m.id}" ${!done || claimed ? "disabled" : ""}>
            ${claimed ? "受取済" : done ? "報酬受取" : "進行中"}
          </button>
        </div>
      `;
    }).join("");

    $("pass-tiers-view").querySelectorAll("[data-claim-pass]").forEach((btn) => {
      btn.onclick = () => claimPassReward(btn.dataset.claimPass);
    });
    $("pass-missions-view").querySelectorAll("[data-claim-mission]").forEach((btn) => {
      btn.onclick = () => claimMission(btn.dataset.claimMission);
    });
  }

  function grantRewardObj(r) {
    const st = S.get();
    if (r.type === "gold") st.gold += r.amount;
    if (r.type === "freeGems") st.freeGems += r.amount;
    if (r.type === "ssrTickets") st.ssrTickets += r.amount;
  }

  function claimPassReward(key) {
    const [kind, lvStr] = key.split(":");
    const lv = Number(lvStr);
    const tier = D.PASS_TIERS.find((t) => t.lv === lv);
    const st = S.get();
    if (!tier || S.getPassLevel() < lv) return;

    if (kind === "free" && !st.claimedPassFree[lv]) {
      st.claimedPassFree[lv] = true;
      grantRewardObj(tier.free);
      toast(`🎁 無料パス報酬「${tier.free.label}」を受け取りました！`);
    } else if (kind === "prem" && st.passPremium && !st.claimedPassPrem[lv]) {
      st.claimedPassPrem[lv] = true;
      grantRewardObj(tier.prem);
      toast(`👑 プレミアム報酬「${tier.prem.label}」を受け取りました！`);
    }
    S.save();
    A.cashRegister();
    syncHeaderAndHud();
    renderPassTab();
  }

  function claimMission(id) {
    const m = D.MISSIONS.find((x) => x.id === id);
    const st = S.get();
    if (!m || st.claimedMissions[id] || (st.stats[m.stat] || 0) < m.target) return;
    st.claimedMissions[id] = true;
    st.freeGems += m.gemReward;
    st.passExp += m.passExp;
    S.save();
    A.levelUp();
    toast(`✅ ミッション達成！ 💠${m.gemReward}ジェム & パスEXP+${m.passExp}`);
    syncHeaderAndHud();
    renderPassTab();
  }

  function renderActiveTab() {
    if (activeTab === "gacha") renderGachaTab();
    else if (activeTab === "shop") renderShopTab();
    else if (activeTab === "party") renderPartyTab();
    else if (activeTab === "pass") renderPassTab();
  }

  // ==================== MODALS: RATES, HISTORY, VIP, DAILY, CONTINUE, SETTINGS ====================
  function showRatesModal() {
    const b = D.GACHA_BANNERS[activeBanner];
    const rows = D.CHARACTERS.map((c) => {
      const rRate = (b.rates[c.rarity] * 100).toFixed(2);
      return `<tr><td><span class="rarity-tag rarity-${c.rarity}">${c.rarity}</span></td><td>${c.emoji} ${c.name}</td><td>${rRate}% (枠内抽選)</td></tr>`;
    }).join("");
    openModal(`
      <div class="modal-header">
        <div class="modal-title">📊 提供割合（${b.name}）</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <p style="font-size:12px;color:#98a4c7;margin-bottom:10px;">
        レアリティ別合計：UR ${(b.rates.UR * 100).toFixed(1)}% / SSR ${(b.rates.SSR * 100).toFixed(1)}% / SR ${(b.rates.SR * 100).toFixed(1)}% / R ${(b.rates.R * 100).toFixed(1)}%
      </p>
      <table class="rates-table">
        <thead><tr><th>レア</th><th>キャラクター</th><th>レアリティ枠確率</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `);
    $("m-close").onclick = closeModal;
  }

  function showHistoryModal() {
    const hist = S.get().pullHistory;
    const body = hist.length
      ? hist
          .map(
            (h) =>
              `<div class="checkout-row"><span><span class="rarity-tag rarity-${h.rarity}">${h.rarity}</span> ${h.emoji} ${h.name}</span><span style="color:#98a4c7;">${h.time}</span></div>`
          )
          .join("")
      : `<p style="font-size:13px;color:#98a4c7;">まだ召喚履歴がありません。</p>`;
    openModal(`
      <div class="modal-header">
        <div class="modal-title">📜 召喚履歴（直近50件）</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <div class="checkout-summary">${body}</div>
    `);
    $("m-close").onclick = closeModal;
  }

  function showVipModal() {
    const st = S.get();
    const curVip = S.getVipTier();
    const rows = D.VIP_TIERS.map(
      (v) => `
      <tr style="${v.level === curVip.level ? "background:rgba(255,204,77,0.12);" : ""}">
        <td><strong>VIP ${v.level}</strong></td>
        <td>¥${v.minYen.toLocaleString()}</td>
        <td>${v.title}</td>
        <td>G +${v.goldBonus}% / スタミナ+${v.maxStaminaBonus}${v.speed3x ? " / 3倍速" : ""}</td>
      </tr>
    `
    ).join("");
    openModal(`
      <div class="modal-header">
        <div class="modal-title">👑 VIPランク特典一覧</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <p style="font-size:12px;color:#cdd8ff;margin-bottom:10px;">
        現在の累計テスト決済額：<strong>¥${st.totalSpentYen.toLocaleString()}</strong>（現在 VIP ${curVip.level}）
      </p>
      <table class="rates-table">
        <thead><tr><th>ランク</th><th>累計テスト決済</th><th>称号</th><th>特典</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `);
    $("m-close").onclick = closeModal;
  }

  function showDailyBonusModal() {
    const st = S.get();
    const today = S.todayKey();
    const normalAvailable = st.dailyBonusClaimedDay !== today;
    const passAvailable = st.monthlyPassActive && st.monthlyPassClaimedDay !== today;

    openModal(`
      <div class="modal-header">
        <div class="modal-title">🎁 デイリーログインボーナス</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <div class="checkout-summary">
        <div class="checkout-row">
          <span>📅 毎日ログイン特典（💠 300 無償ジェム）</span>
          <button class="btn-claim" id="m-claim-daily" ${!normalAvailable ? "disabled" : ""}>${normalAvailable ? "受け取る" : "受取済"}</button>
        </div>
        <div class="checkout-row" style="margin-top:8px;">
          <span>🌙 星屑の祝福パス特典（💠 150 無償ジェム）</span>
          <button class="btn-claim" id="m-claim-pass-daily" ${!passAvailable ? "disabled" : ""}>
            ${!st.monthlyPassActive ? "未加入" : passAvailable ? "受け取る" : "受取済"}
          </button>
        </div>
      </div>
    `);
    $("m-close").onclick = closeModal;
    $("m-claim-daily").onclick = () => {
      st.dailyBonusClaimedDay = today;
      st.freeGems += 300;
      S.save();
      A.levelUp();
      toast("🎁 ログインボーナス 💠300ジェムを獲得！");
      syncHeaderAndHud();
      showDailyBonusModal();
    };
    $("m-claim-pass-daily").onclick = () => {
      if (!st.monthlyPassActive) return;
      st.monthlyPassClaimedDay = today;
      st.freeGems += 150;
      S.save();
      A.levelUp();
      toast("🌙 祝福パスボーナス 💠150ジェムを獲得！");
      syncHeaderAndHud();
      showDailyBonusModal();
    };
  }

  function showSettingsModal() {
    openModal(`
      <div class="modal-header">
        <div class="modal-title">⚙️ 設定・データ管理</div>
        <button class="modal-close" id="m-close">✕</button>
      </div>
      <p style="font-size:13px;color:#cdd8ff;line-height:1.6;margin-bottom:12px;">
        セーブデータはブラウザの localStorage に自動保存されています。<br>
        最初から課金やガチャをやり直したい場合は初期化できます。
      </p>
      <div class="modal-actions">
        <button class="btn-danger" id="m-reset-all">🗑️ セーブデータを初期化する</button>
        <button class="btn-secondary" id="m-close-2">閉じる</button>
      </div>
    `);
    $("m-close").onclick = closeModal;
    $("m-close-2").onclick = closeModal;
    $("m-reset-all").onclick = () => {
      S.resetAll();
      B.syncPartyEntities(true);
      B.cancelBossToFarm();
      closeModal();
      toast("🔄 データを初期化しました（初期石3,000付与）");
      syncHeaderAndHud();
      renderActiveTab();
    };
  }

  // ==================== EVENT BINDINGS ====================
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      A.click();
      switchTab(btn.dataset.tab);
    });
  });

  document.querySelectorAll(".banner-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      A.click();
      activeBanner = btn.dataset.banner;
      renderGachaTab();
    });
  });

  document.querySelectorAll(".pass-sub-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      A.click();
      activePassSub = btn.dataset.sub;
      renderPassTab();
    });
  });

  $("btn-quick-shop").onclick = () => switchTab("shop");
  $("btn-recover-stamina").onclick = () => buyUtilityItem("buy_stamina");
  $("vip-badge-btn").onclick = showVipModal;
  $("btn-open-vip-modal").onclick = showVipModal;
  $("btn-daily-bonus").onclick = showDailyBonusModal;
  $("btn-settings").onclick = showSettingsModal;
  $("btn-show-rates").onclick = showRatesModal;
  $("btn-show-history").onclick = showHistoryModal;
  $("btn-buy-pass").onclick = () => openStripeCheckout({ kind: "pass", id: "pass_prem" });

  $("btn-sound-toggle").onclick = () => {
    const muted = A.toggleMute();
    $("btn-sound-toggle").textContent = muted ? "🔇" : "🔊";
  };

  $("btn-pity-exchange").onclick = () => {
    const res = S.exchangePity();
    if (!res) return;
    A.gachaRainbow();
    showGachaResultsModal([res]);
    B.syncPartyEntities(false);
    syncHeaderAndHud();
    renderGachaTab();
  };

  $("btn-auto-equip").onclick = () => {
    A.click();
    S.autoEquipStrongest();
    B.syncPartyEntities(true);
    toast("⚡ 最強パーティに自動編成しました！");
    syncHeaderAndHud();
    renderPartyTab();
  };

  $("btn-prev-stage").onclick = () => {
    const st = S.get();
    if (B.changeStage(st.stageIdx - 1)) syncHeaderAndHud();
  };
  $("btn-next-stage").onclick = () => {
    const st = S.get();
    if (B.changeStage(st.stageIdx + 1)) syncHeaderAndHud();
  };

  $("btn-boss-challenge").onclick = () => {
    const res = B.startBossChallenge();
    if (!res.ok) {
      openModal(`
        <div class="modal-header">
          <div class="modal-title">⚡ スタミナが不足しています</div>
          <button class="modal-close" id="m-close">✕</button>
        </div>
        <p style="font-size:13px;color:#cdd8ff;">ボス挑戦にはスタミナ10が必要です。ジェム50個でスタミナ+60回復しますか？</p>
        <div class="modal-actions">
          <button class="btn-secondary" id="m-cancel">待つ</button>
          <button class="btn-primary" id="m-refill">🧪 50ジェムで回復する</button>
        </div>
      `);
      $("m-close").onclick = closeModal;
      $("m-cancel").onclick = closeModal;
      $("m-refill").onclick = () => {
        closeModal();
        buyUtilityItem("buy_stamina");
      };
      return;
    }
    A.skill();
    syncHeaderAndHud();
  };

  $("btn-speed-toggle").onclick = () => {
    const st = S.get();
    const can3x = S.hasSpeed3x();
    if (st.battleSpeed === 1) st.battleSpeed = 2;
    else if (st.battleSpeed === 2) {
      if (can3x) st.battleSpeed = 3;
      else {
        st.battleSpeed = 1;
        toast("👑 3倍速は「祝福パス」または「VIP 2」で解放されます！");
      }
    } else st.battleSpeed = 1;
    S.save();
    A.click();
    syncHeaderAndHud();
  };

  $("btn-auto-skill").onclick = () => {
    const st = S.get();
    st.autoSkill = !st.autoSkill;
    S.save();
    A.click();
    syncHeaderAndHud();
  };

  // ==================== BOOT ENGINE ====================
  B.init($("battle-canvas"), {
    onUiSync: () => {
      if (S.tickStaminaRegen()) {
        // Stamina ticked up
      }
      syncHeaderAndHud();
    },
    onStageClear: (stage, gemReward, unlockedNext) => {
      toast(`🏆 ${stage.boss.name} 撃破！ 💠${gemReward}ジェム獲得！`);
      if (unlockedNext) {
        toast("🗺️ 新しいステージが解放されました！（右上の▶で進めます）");
      }
      if (activeTab === "pass") renderPassTab();
    },
    onBossDefeatPrompt: (reason) => {
      openModal(`
        <div class="modal-header">
          <div class="modal-title">💀 ボス戦敗北…</div>
          <button class="modal-close" id="m-close">✕</button>
        </div>
        <p style="font-size:13px;color:#cdd8ff;line-height:1.6;">
          ${reason}<br>
          <strong>100ジェム</strong>を消費して「コンティニュー（HP・SP全回復＋25秒延長）」しますか？
        </p>
        <div class="modal-actions">
          <button class="btn-secondary" id="m-retreat">撤退して周回に戻る</button>
          <button class="btn-primary" id="m-continue">💎 100ジェムでコンティニュー！</button>
        </div>
      `);
      $("m-close").onclick = () => {
        closeModal();
        B.cancelBossToFarm();
      };
      $("m-retreat").onclick = () => {
        closeModal();
        B.cancelBossToFarm();
      };
      $("m-continue").onclick = () => {
        if (!S.spendAnyGems(100)) {
          toast("ジェムが不足しています！ショップへ移動します");
          closeModal();
          B.cancelBossToFarm();
          switchTab("shop");
          return;
        }
        closeModal();
        A.skill();
        B.reviveInBossWithGems();
        syncHeaderAndHud();
      };
    },
  });

  syncHeaderAndHud();
  renderActiveTab();
  handleStripeCheckoutReturn();
})();
