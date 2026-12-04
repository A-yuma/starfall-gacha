const {
  ITEM_CATALOG,
  getStripeTestClient,
  getRequestOrigin,
  readJsonBody,
} = require("./_stripe");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const client = getStripeTestClient();
  if (client.errorStatus) {
    return res.status(client.errorStatus).json({
      code: client.errorCode,
      error: client.errorMessage,
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return res.status(400).json({ error: "不正なリクエスト形式です。" });
  }

  const item = ITEM_CATALOG[body.itemId];
  if (!item) {
    return res.status(400).json({ error: "指定された商品IDが見つかりません。" });
  }

  try {
    const origin = getRequestOrigin(req);
    const session = await client.stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "jpy",
            product_data: {
              name: item.name,
              description: item.description,
            },
            unit_amount: item.unitAmountYen,
          },
          quantity: 1,
        },
      ],
      metadata: {
        kind: item.kind,
        itemId: item.id,
      },
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancelled`,
    });

    return res.status(200).json({
      url: session.url,
      sessionId: session.id,
    });
  } catch (err) {
    console.error("Stripe Checkout creation failed:", err);
    return res.status(500).json({
      error: err.message || "Stripe Checkout セッションの作成に失敗しました。",
    });
  }
};
