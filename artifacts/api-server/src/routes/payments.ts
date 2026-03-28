import { Router, type IRouter } from "express";
import Stripe from "stripe";
import { createHmac } from "node:crypto";
import { requireAuth } from "../lib/auth";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// ─── Stripe ──────────────────────────────────────────────────────────────────

router.post("/payments/stripe/checkout", requireAuth, async (req, res): Promise<void> => {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    res.status(503).json({ error: "Stripe is not configured on this server" });
    return;
  }
  const { amount, currency, successUrl, cancelUrl } = req.body as {
    amount: number; currency: string; successUrl: string; cancelUrl: string;
  };
  if (!amount || !currency || !successUrl || !cancelUrl) {
    res.status(400).json({ error: "amount, currency, successUrl, cancelUrl required" });
    return;
  }
  try {
    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [{
        price_data: {
          currency: currency.toLowerCase(),
          product_data: { name: "MobiShop Order" },
          unit_amount: Math.round(amount * 100),
        },
        quantity: 1,
      }],
      mode: "payment",
      success_url: successUrl,
      cancel_url: cancelUrl,
    });
    res.json({ sessionId: session.id, url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Stripe error";
    logger.error({ err: msg }, "Stripe checkout session creation failed");
    res.status(500).json({ error: msg });
  }
});

router.get("/payments/stripe/verify/:sessionId", requireAuth, async (req, res): Promise<void> => {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) { res.status(503).json({ error: "Stripe not configured" }); return; }
  const raw = Array.isArray(req.params.sessionId) ? req.params.sessionId[0] : req.params.sessionId;
  try {
    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.retrieve(raw);
    res.json({
      paid: session.payment_status === "paid",
      sessionId: session.id,
      paymentIntent: session.payment_intent ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Stripe verify error";
    res.status(500).json({ error: msg });
  }
});

// ─── PayPal ──────────────────────────────────────────────────────────────────

const PAYPAL_SANDBOX = "https://api-m.sandbox.paypal.com";
const PAYPAL_LIVE = "https://api-m.paypal.com";

function paypalBase(): string {
  return process.env.PAYPAL_MODE === "live" ? PAYPAL_LIVE : PAYPAL_SANDBOX;
}

async function getPaypalToken(): Promise<string | null> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) return null;
  const creds = Buffer.from(`${clientId}:${secret}`).toString("base64");
  const r = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${creds}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(8000),
  });
  const d = await r.json() as { access_token?: string };
  return d.access_token ?? null;
}

router.post("/payments/paypal/create", requireAuth, async (req, res): Promise<void> => {
  const token = await getPaypalToken();
  if (!token) { res.status(503).json({ error: "PayPal is not configured on this server" }); return; }
  const { amount, currency, returnUrl, cancelUrl } = req.body as {
    amount: number; currency: string; returnUrl: string; cancelUrl: string;
  };
  if (!amount || !currency || !returnUrl || !cancelUrl) {
    res.status(400).json({ error: "amount, currency, returnUrl, cancelUrl required" });
    return;
  }
  try {
    const r = await fetch(`${paypalBase()}/v2/checkout/orders`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{ amount: { currency_code: currency.toUpperCase(), value: amount.toFixed(2) }, description: "MobiShop Order" }],
        application_context: { return_url: returnUrl, cancel_url: cancelUrl, landing_page: "BILLING", user_action: "PAY_NOW", brand_name: "MobiShop" },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const d = await r.json() as { id?: string; links?: Array<{ rel: string; href: string }> };
    const approvalUrl = d.links?.find(l => l.rel === "approve")?.href ?? null;
    res.json({ paypalOrderId: d.id, approvalUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "PayPal error";
    res.status(500).json({ error: msg });
  }
});

router.post("/payments/paypal/capture", requireAuth, async (req, res): Promise<void> => {
  const token = await getPaypalToken();
  if (!token) { res.status(503).json({ error: "PayPal not configured" }); return; }
  const { paypalOrderId } = req.body as { paypalOrderId: string };
  if (!paypalOrderId) { res.status(400).json({ error: "paypalOrderId required" }); return; }
  try {
    const r = await fetch(`${paypalBase()}/v2/checkout/orders/${paypalOrderId}/capture`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    const d = await r.json() as { id?: string; status?: string; purchase_units?: Array<{ payments?: { captures?: Array<{ id?: string }> } }> };
    const txnId = d.purchase_units?.[0]?.payments?.captures?.[0]?.id ?? null;
    res.json({ captured: d.status === "COMPLETED", transactionId: txnId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "PayPal capture error";
    res.status(500).json({ error: msg });
  }
});

// ─── JazzCash ────────────────────────────────────────────────────────────────

router.post("/payments/jazzcash", requireAuth, async (req, res): Promise<void> => {
  const merchantId = process.env.JAZZCASH_MERCHANT_ID;
  const password = process.env.JAZZCASH_PASSWORD;
  const salt = process.env.JAZZCASH_INTEGRITY_SALT;
  if (!merchantId || !password || !salt) {
    res.status(503).json({ error: "JazzCash is not configured on this server" }); return;
  }
  const { amount, orderId, returnUrl } = req.body as { amount: number; orderId: number | string; returnUrl: string };
  if (!amount || !orderId || !returnUrl) {
    res.status(400).json({ error: "amount, orderId, returnUrl required" }); return;
  }
  const amountPaisas = Math.round(amount * 100).toString().padStart(10, "0");
  const now = new Date();
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  const txnDateTime = `${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const expiry = new Date(now.getTime() + 30 * 60 * 1000);
  const expiryDateTime = `${expiry.getFullYear()}${pad(expiry.getMonth()+1)}${pad(expiry.getDate())}${pad(expiry.getHours())}${pad(expiry.getMinutes())}${pad(expiry.getSeconds())}`;
  const txnRefNo = `T${Date.now()}`;

  const params: Record<string, string> = {
    pp_Amount: amountPaisas,
    pp_BillReference: `ORDER${orderId}`,
    pp_Description: `MobiShop Order #${orderId}`,
    pp_IsRegisteredConsumer: "0",
    pp_Language: "EN",
    pp_MerchantID: merchantId,
    pp_Password: password,
    pp_ProductID: "",
    pp_ReturnURL: returnUrl,
    pp_SubMerchantID: "",
    pp_TxnCurrency: "PKR",
    pp_TxnDateTime: txnDateTime,
    pp_TxnExpiryDateTime: expiryDateTime,
    pp_TxnRefNo: txnRefNo,
    pp_TxnType: "MWALLET",
    pp_Version: "1.1",
  };

  const sortedVals = Object.keys(params).sort().map(k => params[k]).filter(v => v !== "");
  const hashStr = [salt, ...sortedVals].join("&");
  const signature = createHmac("sha256", salt).update(hashStr).digest("hex");

  const isSandbox = process.env.JAZZCASH_MODE !== "live";
  const gatewayUrl = isSandbox
    ? "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/"
    : "https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/";

  res.json({ formUrl: gatewayUrl, params: { ...params, pp_SecureHash: signature } });
});

// Auto-submit HTML form page for JazzCash (server-side POST redirect)
router.get("/payments/jazzcash/form", (_req, res): void => {
  const q = _req.query as Record<string, string>;
  const fields = Object.entries(q)
    .filter(([k]) => k !== "formUrl")
    .map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/"/g, "&quot;")}">`)
    .join("\n");
  const formUrl = q.formUrl ?? "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/";
  res.setHeader("Content-Type", "text/html");
  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JazzCash</title><style>body{background:#0a0a0a;color:#fff;font-family:sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0}p{color:#aaa}</style></head><body><p>Redirecting to JazzCash...</p><form id="f" method="POST" action="${formUrl}">${fields}</form><script>document.getElementById('f').submit();</script></body></html>`);
});

// ─── Easypaisa ───────────────────────────────────────────────────────────────

router.post("/payments/easypaisa", requireAuth, async (req, res): Promise<void> => {
  const storeId = process.env.EASYPAISA_STORE_ID;
  const hashKey = process.env.EASYPAISA_HASH_KEY;
  if (!storeId || !hashKey) {
    res.status(503).json({ error: "Easypaisa is not configured on this server" }); return;
  }
  const { amount, orderId, mobileNumber } = req.body as { amount: number; orderId: number | string; mobileNumber?: string };
  if (!amount || !orderId) {
    res.status(400).json({ error: "amount, orderId required" }); return;
  }
  const orderRefNum = `EP${Date.now()}`;
  const amountPaisas = Math.round(amount * 100).toString();
  const now = new Date();
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  const txnDateTime = `${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  const hashData = `amount=${amountPaisas}&orderRefNum=${orderRefNum}&storeId=${storeId}&transactionDateTime=${txnDateTime}`;
  const hash = createHmac("sha256", hashKey).update(hashData).digest("hex");

  const isSandbox = process.env.EASYPAISA_MODE !== "live";
  const baseUrl = isSandbox
    ? "https://easypay.easypaisa.com.pk/tpg/v1/sandbox/transaction/initiate-ma-transaction"
    : "https://easypay.easypaisa.com.pk/tpg/v1/transaction/initiate-ma-transaction";

  res.json({
    url: baseUrl,
    params: {
      storeId,
      amount: amountPaisas,
      orderRefNum,
      transactionDateTime: txnDateTime,
      mobileNum: mobileNumber ?? "",
      emailAddress: "",
      paymentMethod: "MA",
      signature: hash,
      expiryDate: txnDateTime,
    },
  });
});

// Auto-submit form for Easypaisa
router.get("/payments/easypaisa/form", (_req, res): void => {
  const q = _req.query as Record<string, string>;
  const fields = Object.entries(q)
    .filter(([k]) => k !== "baseUrl")
    .map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/"/g, "&quot;")}">`)
    .join("\n");
  const baseUrl = q.baseUrl ?? "https://easypay.easypaisa.com.pk/tpg/v1/sandbox/transaction/initiate-ma-transaction";
  res.setHeader("Content-Type", "text/html");
  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Easypaisa</title><style>body{background:#0a0a0a;color:#fff;font-family:sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0}p{color:#aaa}</style></head><body><p>Redirecting to Easypaisa...</p><form id="f" method="POST" action="${baseUrl}">${fields}</form><script>document.getElementById('f').submit();</script></body></html>`);
});

// ─── Payment Callback (WebBrowser return URL) ─────────────────────────────────

router.get("/payments/callback", (req, res): void => {
  const status = req.query.status ?? "success";
  const isSuccess = status !== "cancelled" && status !== "cancel";
  res.setHeader("Content-Type", "text/html");
  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${isSuccess ? "Payment Complete" : "Payment Cancelled"}</title><style>body{background:#0a0a0a;font-family:sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0}.card{text-align:center;padding:32px;background:#1a1a1a;border-radius:16px;max-width:300px;border:1px solid #222}h2{color:${isSuccess ? "#22c55e" : "#ef4444"};margin:0 0 12px}p{color:#aaa;margin:0;font-size:14px}</style></head><body><div class="card"><h2>${isSuccess ? "✓ Payment Complete" : "✕ Payment Cancelled"}</h2><p>${isSuccess ? "Return to the MobiShop app to complete your order." : "Your payment was not completed. Return to the app and try again."}</p></div></body></html>`);
});

// ─── Status check ─────────────────────────────────────────────────────────────

router.get("/payments/status", (_req, res): void => {
  res.json({
    stripe: !!process.env.STRIPE_SECRET_KEY,
    paypal: !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
    jazzcash: !!(process.env.JAZZCASH_MERCHANT_ID && process.env.JAZZCASH_PASSWORD),
    easypaisa: !!(process.env.EASYPAISA_STORE_ID && process.env.EASYPAISA_HASH_KEY),
  });
});

export default router;
