const Stripe = require("stripe");

// Server-side authoritative item catalog (prices strictly defined in code, JPY zero-decimal)
const ITEM_CATALOG = {
  pack_starter: {
    kind: "pack",
    id: "pack_starter",
    name: "初心者応援パック",
    description: "有償300💎 + 無償300💠 + SSR確定チケット×1 + 5,000G",
    unitAmountYen: 160,
  },
  pack_monthly: {
    kind: "pack",
    id: "pack_monthly",
    name: "星屑の祝福パス（30日）",
    description: "有償600💎 + 無償300💠 + 毎日150💠受取 + 3倍速解放",
    unitAmountYen: 600,
  },
  pack_growth: {
    kind: "pack",
    id: "pack_growth",
    name: "限界突破＆強化パック",
    description: "有償1,500💎 + 無償600💠 + SSR確定チケ×1 + 25,000G",
    unitAmountYen: 1500,
  },
  pack_royal: {
    kind: "pack",
    id: "pack_royal",
    name: "星界の覇者ロイヤルパック",
    description: "有償5,000💎 + 無償2,000💠 + SSR確定チケ×2 + 80,000G",
    unitAmountYen: 4800,
  },
  gem_160: {
    kind: "gem",
    id: "gem_160",
    name: "スタージェム 160個パック",
    description: "有償スタージェム 160個（初回2倍）+ おまけ無償ジェム 20個",
    unitAmountYen: 160,
  },
  gem_600: {
    kind: "gem",
    id: "gem_600",
    name: "スタージェム 600個パック",
    description: "有償スタージェム 600個（初回2倍）+ おまけ無償ジェム 100個",
    unitAmountYen: 600,
  },
  gem_1500: {
    kind: "gem",
    id: "gem_1500",
    name: "スタージェム 1,500個パック",
    description: "有償スタージェム 1,500個（初回2倍）+ おまけ無償ジェム 350個",
    unitAmountYen: 1500,
  },
  gem_3000: {
    kind: "gem",
    id: "gem_3000",
    name: "スタージェム 3,000個パック",
    description: "有償スタージェム 3,000個（初回2倍）+ おまけ無償ジェム 900個",
    unitAmountYen: 3000,
  },
  gem_5000: {
    kind: "gem",
    id: "gem_5000",
    name: "スタージェム 5,000個パック",
    description: "有償スタージェム 5,000個（初回2倍）+ おまけ無償ジェム 1,800個",
    unitAmountYen: 5000,
  },
  gem_10000: {
    kind: "gem",
    id: "gem_10000",
    name: "スタージェム 10,000個パック",
    description: "有償スタージェム 10,000個（初回2倍）+ おまけ無償ジェム 4,500個",
    unitAmountYen: 10000,
  },
  pass_prem: {
    kind: "pass",
    id: "pass_prem",
    name: "星屑バトルパス・プレミアム解放",
    description: "シーズン1のプレミアム報酬ラインを即時アンロック",
    unitAmountYen: 1200,
  },
};

function getStripeTestClient() {
  const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!secretKey) {
    return {
      errorStatus: 503,
      errorCode: "STRIPE_NOT_CONFIGURED",
      errorMessage:
        ".env.local（または Vercel 環境変数）に STRIPE_SECRET_KEY (sk_test_...) が設定されていません。",
    };
  }
  if (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("rk_test_")) {
    return {
      errorStatus: 400,
      errorCode: "TEST_MODE_ONLY",
      errorMessage:
        "安全のためテスト環境のキー（sk_test_... または rk_test_...）のみ使用できます。",
    };
  }
  return { stripe: new Stripe(secretKey) };
}

function getRequestOrigin(req) {
  const protoHeader = req.headers["x-forwarded-proto"];
  const proto = protoHeader ? String(protoHeader).split(",")[0].trim() : "http";
  const hostHeader = req.headers["x-forwarded-host"] || req.headers.host || "127.0.0.1:8765";
  const host = String(hostHeader).split(",")[0].trim();
  return `${proto}://${host}`;
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  return JSON.parse(raw);
}

module.exports = {
  ITEM_CATALOG,
  getStripeTestClient,
  getRequestOrigin,
  readJsonBody,
};
