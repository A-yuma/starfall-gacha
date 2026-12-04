const { ITEM_CATALOG, getStripeTestClient } = require("./_stripe");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const client = getStripeTestClient();
  if (client.errorStatus) {
    return res.status(client.errorStatus).json({
      code: client.errorCode,
      error: client.errorMessage,
    });
  }

  const reqUrl = new URL(req.url, "http://localhost");
  const sessionId = (reqUrl.searchParams.get("session_id") || "").trim();
  if (!sessionId || !sessionId.startsWith("cs_test_")) {
    return res.status(400).json({
      error: "有効なテスト用 Checkout Session ID (cs_test_...) が必要です。",
    });
  }

  try {
    const session = await client.stripe.checkout.sessions.retrieve(sessionId);
    if (session.livemode) {
      return res.status(400).json({ error: "テストモードのセッションのみ処理できます。" });
    }
    if (session.payment_status !== "paid") {
      return res.status(200).json({
        paid: false,
        paymentStatus: session.payment_status,
      });
    }

    const itemId = session.metadata && session.metadata.itemId;
    const item = ITEM_CATALOG[itemId];
    if (!item) {
      return res.status(400).json({ error: "セッションに紐づく商品情報が無効です。" });
    }

    return res.status(200).json({
      paid: true,
      sessionId: session.id,
      kind: item.kind,
      itemId: item.id,
      amountTotal: session.amount_total,
    });
  } catch (err) {
    console.error("Stripe session verification failed:", err);
    return res.status(500).json({
      error: err.message || "決済結果の検証に失敗しました。",
    });
  }
};
