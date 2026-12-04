# 星屑のクロニクル 〜召喚と課金の勇者〜

**Stripe Checkout（テスト環境・`price_data`・Webhook不要）** によるアイテム課金を搭載した、オートバトル＆ガチャRPGです。

## セットアップ（ローカル開発）

1. `.env.local` に Stripe のテスト環境用シークレットキー（`sk_test_` で始まるキー）を貼り付けます。
   ```env
   STRIPE_SECRET_KEY=<ここにテスト用シークレットキーを貼り付け>
   ```
2. 依存関係をインストールして開発サーバーを起動します：
   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```
3. ブラウザで `http://127.0.0.1:8765/` を開きます。

## Stripe Checkout の仕組み（Webhook不要・テスト環境専用）
- [api/_stripe.js](./api/_stripe.js): サーバー側で全アイテムの円建て金額（`unit_amount`）と説明を管理し、`sk_test_` / `rk_test_` 以外のキーを拒否します。
- [api/create-checkout-session.js](./api/create-checkout-session.js): `POST /api/create-checkout-session` で `price_data` を使った 1回払い（`mode: "payment"`）Checkout Session を作成します。
- [api/verify-checkout.js](./api/verify-checkout.js): 決済成功後にリダイレクトされた `session_id` を `GET /api/verify-checkout?session_id=...` で Stripe API に問い合わせて検証（`payment_status === "paid"`）し、クライアント側で重複付与を防止しつつアイテムを付与します。

## Vercel へのデプロイ
1. Vercel のプロジェクト設定（**Settings > Environment Variables**）に `STRIPE_SECRET_KEY`（`sk_test_...`）を設定します。
2. デプロイを実行します：
   ```powershell
   npm.cmd run deploy:prod
   ```
   （または GitHub リポジトリを Vercel に Import して自動デプロイできます）
