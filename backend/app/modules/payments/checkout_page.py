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
