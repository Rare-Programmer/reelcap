import http from "node:http";

const V2_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>PulsePay Checkout</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    background: radial-gradient(circle at 20% 20%, #e0f2fe 0%, #f8fafc 48%, #eef2ff 100%);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    color: #0f172a;
    display: flex; align-items: center; justify-content: center;
    padding: 32px;
  }
  .shell {
    width: 920px; background: #ffffff;
    border: 1px solid #e2e8f0; border-radius: 20px;
    box-shadow: 0 24px 60px rgba(15, 23, 42, 0.08);
    display: grid; grid-template-columns: 1.15fr 0.85fr;
    overflow: hidden;
  }
  .left { padding: 36px; border-right: 1px solid #f1f5f9; display: flex; flex-direction: column; gap: 22px; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; }
  .logo { width: 28px; height: 28px; border-radius: 8px; background: linear-gradient(135deg, #0284c7, #4f46e5); display: grid; place-items: center; color: #fff; font-size: 14px; }
  h1 { font-size: 24px; letter-spacing: -0.02em; }
  .sub { color: #64748b; font-size: 14px; margin-top: 4px; }
  .toggle-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: #f1f5f9; padding: 5px; border-radius: 12px; }
  .toggle-btn {
    border: none; background: transparent; padding: 10px 14px; border-radius: 9px;
    font-weight: 600; font-size: 14px; color: #475569; cursor: pointer; transition: all 140ms ease;
  }
  .toggle-btn.active { background: #ffffff; color: #0f172a; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08); }
  .badge { font-size: 11px; background: #dcfce7; color: #166534; padding: 2px 7px; border-radius: 999px; margin-left: 6px; }
  .field-label { font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 8px; display: block; }
  .promo-row { display: flex; gap: 10px; }
  input {
    flex: 1; padding: 11px 14px; border: 1.5px solid #cbd5e1; border-radius: 10px;
    font-size: 14px; outline: none; transition: border-color 140ms ease;
  }
  input:focus { border-color: #0284c7; }
  .btn-secondary {
    padding: 11px 18px; border-radius: 10px; border: 1.5px solid #0f172a;
    background: #0f172a; color: #ffffff; font-weight: 600; font-size: 14px; cursor: pointer;
  }
  .promo-msg { font-size: 13px; margin-top: 8px; min-height: 18px; color: #16a34a; font-weight: 600; }
  .right { background: #f8fafc; padding: 36px; display: flex; flex-direction: column; justify-content: space-between; gap: 20px; }
  .summary-title { font-size: 15px; font-weight: 700; color: #334155; margin-bottom: 14px; }
  .line { display: flex; justify-content: space-between; font-size: 14px; color: #475569; margin-bottom: 10px; }
  .line.discount { color: #16a34a; font-weight: 600; }
  .divider { height: 1px; background: #e2e8f0; margin: 14px 0; }
  .total-row { display: flex; justify-content: space-between; align-items: baseline; }
  .total-label { font-size: 15px; font-weight: 700; }
  .total-val { font-size: 30px; font-weight: 800; letter-spacing: -0.03em; color: #0f172a; }
  .btn-primary {
    width: 100%; padding: 14px; border: none; border-radius: 12px;
    background: linear-gradient(135deg, #0284c7, #4f46e5);
    color: #ffffff; font-size: 15px; font-weight: 700; cursor: pointer;
    box-shadow: 0 10px 24px rgba(37, 99, 235, 0.25);
  }
  .status {
    padding: 12px 14px; border-radius: 10px; background: #ecfdf5; border: 1px solid #a7f3d0;
    color: #065f46; font-size: 13.5px; font-weight: 600; display: none; text-align: center;
  }
  .status.visible { display: block; }
</style>
</head>
<body>
  <div class="shell">
    <div class="left">
      <div class="brand"><div class="logo">P</div><span>PulsePay Pro</span></div>
      <div>
        <h1>Upgrade your workspace</h1>
        <p class="sub">Predictable team pricing with instant promo code verification.</p>
      </div>
      <div>
        <span class="field-label">Billing cycle</span>
        <div class="toggle-row">
          <button id="billing-monthly" class="toggle-btn active" type="button">Monthly ($49/mo)</button>
          <button id="billing-annual" class="toggle-btn" type="button">Annual <span class="badge">Save $98</span></button>
        </div>
      </div>
      <div>
        <label class="field-label" for="promo-input">Discount code</label>
        <div class="promo-row">
          <input id="promo-input" type="text" placeholder="Try LAUNCH20" />
          <button id="apply-promo" class="btn-secondary" type="button">Apply</button>
        </div>
        <div id="promo-msg" class="promo-msg"></div>
      </div>
    </div>
    <div class="right">
      <div>
        <div class="summary-title">Order summary</div>
        <div class="line"><span id="plan-label">Pro Plan (Monthly)</span><span id="subtotal">$49.00</span></div>
        <div class="line discount" id="discount-row" style="display:none;"><span>Promo LAUNCH20 (20% off)</span><span id="discount-val">-$9.80</span></div>
        <div class="divider"></div>
        <div class="total-row"><span class="total-label">Due today</span><span id="total-val" class="total-val">$49.00</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;">
        <button id="submit-order" class="btn-primary" type="button">Complete Demo Order</button>
        <div id="order-status" class="status">Order Confirmed · Receipt #PP-2026</div>
      </div>
    </div>
  </div>
<script>
  let annual = false;
  let discountPct = 0;

  function render() {
    const base = annual ? 490 : 49;
    const disc = +(base * discountPct).toFixed(2);
    const total = +(base - disc).toFixed(2);
    document.getElementById("billing-monthly").classList.toggle("active", !annual);
    document.getElementById("billing-annual").classList.toggle("active", annual);
    document.getElementById("plan-label").textContent = annual ? "Pro Plan (Annual)" : "Pro Plan (Monthly)";
    document.getElementById("subtotal").textContent = "$" + base.toFixed(2);
    document.getElementById("discount-row").style.display = discountPct > 0 ? "flex" : "none";
    document.getElementById("discount-val").textContent = "-$" + disc.toFixed(2);
    document.getElementById("total-val").textContent = "$" + total.toFixed(2);
  }

  document.getElementById("billing-monthly").onclick = () => { annual = false; render(); };
  document.getElementById("billing-annual").onclick = () => { annual = true; render(); };
  document.getElementById("apply-promo").onclick = () => {
    const code = document.getElementById("promo-input").value.trim().toUpperCase();
    const msg = document.getElementById("promo-msg");
    if (code === "LAUNCH20" || code === "CODEX20") {
      discountPct = 0.2;
      msg.textContent = "Applied " + code + ": 20% off your workspace.";
    } else {
      discountPct = 0;
      msg.textContent = "Code not recognized.";
    }
    render();
  };
  document.getElementById("submit-order").onclick = () => {
    document.getElementById("order-status").classList.add("visible");
  };
</script>
</body>
</html>`;

const V1_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>PulsePay Checkout (Legacy v1)</title>
<style>
  body { font-family: Arial, sans-serif; background: #e5e7eb; padding: 24px; color: #111; font-size: 18px; }
  .box { max-width: 920px; margin: 150px auto; background: #fff; border: 1px solid #9ca3af; padding: 32px; }
  h1 { font-size: 26px; margin-bottom: 6px; }
  .row { margin: 12px 0; }
  button { padding: 8px 14px; font-size: 16px; background: #d1d5db; border: 1px solid #6b7280; }
  input { padding: 7px; width: 360px; font-size: 16px; border: 1px solid #6b7280; }
</style>
</head>
<body>
  <div class="box">
    <h1>PulsePay Checkout v1</h1>
    <p>Basic checkout form</p>
    <div class="row">
      <button type="button">Monthly $49</button>
      <button type="button">Annual $490</button>
    </div>
    <div class="row">
      <input type="text" placeholder="Promo code" />
      <button type="button">Apply</button>
    </div>
    <div class="row"><strong>Total: $49.00</strong></div>
    <div class="row"><button type="button">Submit</button></div>
  </div>
</body>
</html>`;

export function startSampleApp(port = 0) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      if (reqPath === "/v1") {
        res.end(V1_HTML);
        return;
      }
      res.end(V2_HTML);
    });
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

export function getDefaultDemoFlow(baseUrl) {
  return {
    name: "pulsepay-checkout-demo",
    title: "PulsePay: Apply Discount Code",
    subtitle: "Annual billing + promo code checkout, recorded by an agent",
    url: baseUrl,
    zoom: true,
    cursor: true,
    captions: true,
    makeGif: true,
    steps: [
      { action: "wait", ms: 900, caption: "Open PulsePay workspace checkout" },
      { action: "hover", selector: "#billing-monthly", moveMs: 700, pauseMs: 650, caption: "Compare Monthly ($49/mo) vs Annual" },
      { action: "click", selector: "#billing-annual", moveMs: 650, pauseMs: 950, caption: "Switch to Annual billing ($490/yr)" },
      { action: "fill", selector: "#promo-input", value: "LAUNCH20", moveMs: 720, delayMs: 85, pauseMs: 800, caption: "Enter promo code LAUNCH20" },
      { action: "click", selector: "#apply-promo", moveMs: 620, pauseMs: 1200, caption: "Apply 20% discount -> $392.00 due" },
      { action: "hover", selector: "#total-val", moveMs: 680, pauseMs: 850, caption: "Instant savings verified: -$98.00" },
      { action: "click", selector: "#submit-order", moveMs: 680, pauseMs: 1000, caption: "Complete workspace order" },
      { action: "assert_text", selector: "#order-status", text: "Confirmed", moveMs: 560, pauseMs: 1400, caption: "Order Confirmed · Receipt #PP-2026" },
    ],
  };
}
