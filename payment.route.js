// src/routes/payment.razorpay.js
const express = require("express");
const Router = express.Router();
const Razorpay = require("razorpay");
const crypto = require("crypto");

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
  console.error("RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET missing in env");
}

const razorpay = new Razorpay({
  key_id: RAZORPAY_KEY_ID,
  key_secret: RAZORPAY_KEY_SECRET,
});

// create-order: frontend posts amount, currency, receipt, notes
Router.post("/create-order", async (req, res) => {
  try {
    const { amount, currency = "INR", receipt, notes = {}, form = {} } = req.body;

    if (!amount || typeof amount !== "number") return res.status(400).json({ error: "Invalid amount" });

    const options = {
      amount, // amount in paise
      currency,
      receipt: receipt || `receipt_${Date.now()}`,
      payment_capture: 1, // 1 = auto-capture
      notes: { ...notes, form: JSON.stringify({ name: form.name, phone: form.phone, email: form.email }) },
    };

    const order = await razorpay.orders.create(options);
    // return order id and details to frontend
    return res.json({ id: order.id, amount: order.amount, currency: order.currency });
  } catch (err) {
    console.error("Razorpay create-order error:", err);
    return res.status(500).json({ error: "Failed to create order", details: err?.message });
  }
});

// verify: frontend posts razorpay_payment_id, razorpay_order_id, razorpay_signature
Router.post("/verify", async (req, res) => {
  try {
    const { razorpay_payment_id, razorpay_order_id, razorpay_signature, form = {} } = req.body;
    if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
      return res.status(400).json({ error: "Missing verification parameters" });
    }

    // Compute expected signature
    const generatedSignature = crypto.createHmac("sha256", RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      console.warn("Signature mismatch", { generatedSignature, razorpay_signature });
      return res.status(400).json({ error: "Invalid signature" });
    }

    // Optionally fetch payment info from Razorpay API for record
    const payment = await razorpay.payments.fetch(razorpay_payment_id).catch(() => null);

    // TODO: Save payment and order to your DB, associate with pickup request
    // e.g. save payment.id, payment.status, amount, form info etc.

    // Emit realtime event if io is available on app
    try {
      const app = req.app;
      const io = app && app.get && app.get("io");
      if (io) {
        io.emit("payment:completed", {
          payment: payment || { id: razorpay_payment_id, order_id: razorpay_order_id },
          form,
        });
      }
    } catch (e) {
      console.warn("Realtime emit failed", e);
    }

    return res.json({ ok: true, payment, message: "Payment verified" });
  } catch (err) {
    console.error("Razorpay verify error:", err);
    return res.status(500).json({ error: "Verification failed", details: err?.message });
  }
});

module.exports = Router;

