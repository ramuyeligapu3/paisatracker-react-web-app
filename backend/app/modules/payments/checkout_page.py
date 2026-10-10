"""Auto-submitting POST bridge for hosted checkouts (PayU).
Every value is HTML-escaped: the old page interpolated raw values (XSS)."""
from html import escape
from typing import Any, Dict

SECURITY_HEADERS = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": ("default-src 'none'; style-src 'unsafe-inline'; "
                                "script-src 'unsafe-inline'; form-action https:"),
}

RAZORPAY_SECURITY_HEADERS = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": (
        "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; "
        "script-src * 'unsafe-inline' 'unsafe-eval'; "
        "style-src * 'unsafe-inline'; "
        "img-src * data: blob:; "
        "connect-src *; "
        "frame-src *;"
    ),
}


def render_post_bridge(action_url: str, fields: Dict[str, Any], *, gateway_label: str = "payment gateway") -> str:
    if not action_url.startswith("https://"):
        raise ValueError("Checkout target must be https")
    inputs = "\n".join(
        f'    <input type="hidden" name="{escape(str(k), quote=True)}" value="{escape(str(v), quote=True)}">'
        for k, v in fields.items() if v is not None)
    label = escape(gateway_label)
    return f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Redirecting to {label}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#0F172A;color:#fff;
display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0}}
.l{{border:4px solid rgba(255,255,255,.1);border-top-color:#10B981;border-radius:50%;width:44px;height:44px;
animation:s .8s linear infinite;margin-bottom:20px}}@keyframes s{{to{{transform:rotate(360deg)}}}}
p{{color:#94A3B8;font-size:13px}}</style></head>
<body><div class="l"></div><h3>Securing your connection...</h3><p>Transferring to {label}</p>
<form id="f" method="POST" action="{escape(action_url, quote=True)}">
{inputs}
  <noscript><button type="submit">Continue</button></noscript>
</form>
<script>document.getElementById("f").submit();</script>
</body></html>"""


def render_razorpay_bridge(
    key_id: str,
    order_id: str,
    amount: int,
    currency: str,
    payment_id: str,
    verify_url: str,
    callback_url: str,
) -> str:
    escaped_key = escape(key_id, quote=True)
    escaped_order = escape(order_id, quote=True)
    escaped_curr = escape(currency or "INR", quote=True)
    escaped_pid = escape(payment_id, quote=True)
    escaped_verify = escape(verify_url, quote=True)
    escaped_callback = escape(callback_url, quote=True)

    return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Razorpay Secure Checkout</title>
  <style>
    body {{
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #0F172A;
      color: #FFFFFF;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
      text-align: center;
    }}
    .loader {{
      border: 4px solid rgba(255, 255, 255, 0.1);
      border-top-color: #0B72E7;
      border-radius: 50%;
      width: 44px;
      height: 44px;
      animation: spin 0.8s linear infinite;
      margin-bottom: 20px;
    }}
    @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
    h3 {{ margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: #F8FAFC; }}
    p {{ color: #94A3B8; font-size: 13px; margin: 0 0 16px 0; line-height: 1.4; }}
    .btn {{
      padding: 12px 24px;
      background-color: #0B72E7;
      color: white;
      border: none;
      border-radius: 12px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      text-decoration: none;
      box-shadow: 0 4px 12px rgba(11, 114, 231, 0.3);
    }}
  </style>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <div class="loader" id="loader"></div>
  <h3 id="heading">Opening Razorpay Checkout...</h3>
  <p id="subtext">Please complete your payment in the popup window.</p>
  <button id="retryBtn" class="btn" style="display:none;" onclick="openCheckout()">Re-open Payment Modal</button>

  <script>
    const options = {{
      "key": "{escaped_key}",
      "amount": {amount},
      "currency": "{escaped_curr}",
      "name": "PaisaTracker Subscription",
      "description": "Pro Plan Membership",
      "order_id": "{escaped_order}",
      "handler": function (response) {{
        document.getElementById('heading').innerText = "Verifying Payment...";
        document.getElementById('subtext').innerText = "Please wait while we verify your payment with bank.";
        document.getElementById('loader').style.display = "block";
        document.getElementById('retryBtn').style.display = "none";
        
        fetch("{escaped_verify}", {{
          method: "POST",
          headers: {{ "Content-Type": "application/json" }},
          body: JSON.stringify({{
            raw_data: {{
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            }}
          }})
        }})
        .then(res => res.json())
        .then(data => {{
          window.location.href = "{escaped_callback}?payment_id={escaped_pid}&status=" + (data.success ? "success" : "failure");
        }})
        .catch(err => {{
          window.location.href = "{escaped_callback}?payment_id={escaped_pid}&status=error";
        }});
      }},
      "modal": {{
        "ondismiss": function() {{
          document.getElementById('heading').innerText = "Payment Cancelled";
          document.getElementById('subtext').innerText = "You closed the payment dialog.";
          document.getElementById('loader').style.display = "none";
          document.getElementById('retryBtn').style.display = "inline-block";
        }}
      }},
      "theme": {{
        "color": "#0B72E7"
      }}
    }};

    function openCheckout() {{
      try {{
        const rzp = new Razorpay(options);
        rzp.on('payment.failed', function (response){{
          document.getElementById('heading').innerText = "Payment Failed";
          document.getElementById('subtext').innerText = (response.error && response.error.description) ? response.error.description : "Transaction could not be completed";
          document.getElementById('loader').style.display = "none";
          document.getElementById('retryBtn').style.display = "inline-block";
        }});
        rzp.open();
      }} catch(e) {{
        document.getElementById('heading').innerText = "Unable to load Razorpay SDK";
        document.getElementById('subtext').innerText = e.message;
        document.getElementById('loader').style.display = "none";
        document.getElementById('retryBtn').style.display = "inline-block";
      }}
    }}

    window.onload = function() {{
      openCheckout();
    }};
  </script>
</body>
</html>"""

