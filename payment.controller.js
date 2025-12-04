// backend/src/controllers/payment.controller.js

const Stripe = require("stripe");

const STRIPE_SECRET = process.env.STRIPE_SECRET_KEY;
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || null;

if (!STRIPE_SECRET) {
  console.error("❌ Missing STRIPE_SECRET_KEY in .env file");
}

const stripe = STRIPE_SECRET
  ? new Stripe(STRIPE_SECRET, { apiVersion: "2023-10-16" })
  : null;

/**
 * POST /payment/create-checkout-session
 * Expects:
 *  {
 *    amount: number,
 *    currency: "inr",
 *    description: "",
 *    form: {},
 *    metadata: {}
 *  }
 */
exports.createCheckoutSession = async (req, res) => {
  try {
    if (!stripe) {
      return res.status(500).json({ error: "Stripe not initialized on server" });
    }

    const {
      amount,
      currency = "inr",
      description = "Courier Pickup Payment",
      form = {},
      metadata = {}
    } = req.body;

    if (!amount || typeof amount !== "number") {
      return res.status(400).json({
        error: "`amount` is required and must be a number (in paisa)"
      });
    }

    const YOUR_DOMAIN = (
      process.env.CLIENT_URL ||
      process.env.FRONTEND_URL ||
      "http://localhost:5173"
    ).replace(/\/$/, "");

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: currency.toLowerCase(),
            product_data: {
              name: description,
              metadata: { pickup_service: form.service, ...metadata }
            },
            unit_amount: amount
          },
          quantity: 1
        }
      ],
      success_url: `${YOUR_DOMAIN}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${YOUR_DOMAIN}/payment-cancel`,
      metadata: {
        ...metadata,
        customer_name: form.name || "",
        customer_email: form.email || "",
        service: form.service || "Standard pickup"
      }
    });

    // Emit realtime event to frontend
    try {
      const io = req.app.get("io");
      if (io) {
        io.emit("payment:initiated", {
          sessionId: session.id,
          amount,
          currency,
          url: session.url,
          email: form.email,
          service: form.service,
          when: new Date().toISOString()
        });
      }
    } catch (emitErr) {
      console.warn("⚠ Could not emit payment:initiated", emitErr);
    }

    return res.json({ url: session.url, id: session.id });
  } catch (err) {
    console.error("💥 createCheckoutSession error:", err);
    return res.status(500).json({
      error: err.raw?.message || err.message || "Stripe session creation failed"
    });
  }
};

/**
 * POST /payment/webhook
 *
 * IMPORTANT:
 * webhook route MUST use express.raw({ type: "application/json" })
 * server.js MUST mount webhook BEFORE express.json()
 */
exports.webhookHandler = async (req, res) => {
  try {
    if (!stripe) {
      return res.status(500).send("Stripe not initialized");
    }

    const sig = req.headers["stripe-signature"];
    let event;

    // Verify signature
    if (WEBHOOK_SECRET) {
      try {
        event = stripe.webhooks.constructEvent(
          req.rawBody,
          sig,
          WEBHOOK_SECRET
        );
      } catch (err) {
        console.error("❌ Webhook signature verification failed:", err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
      }
    } else {
      // fallback unsafe mode
      event = req.body;
    }

    // Handle event types
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;

        // Emit realtime confirmation event
        try {
          const io = req.app.get("io");
          if (io) {
            io.emit("payment:completed", {
              sessionId: session.id,
              email: session.customer_details?.email || session.metadata?.customer_email,
              amount_total: session.amount_total,
              currency: session.currency,
              status: session.payment_status,
              when: new Date().toISOString()
            });
          }
        } catch (emitErr) {
          console.warn("⚠ Could not emit payment:completed", emitErr);
        }

        // OPTIONAL — Save to DB
        // await Payment.create({ sessionId: session.id, ... })

        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
        break;
    }

    res.json({ received: true });
  } catch (err) {
    console.error("💥 webhookHandler error:", err);
    return res.status(500).send("Server error in webhook");
  }
};
