# backend/app/core/email.py
import asyncio
import logging
from typing import Optional
import resend
from .config import settings

logger = logging.getLogger(__name__)

# Configure Resend
resend.api_key = settings.RESEND_API_KEY

def send_email(to: str, subject: str, html_body: str, text_body: Optional[str] = None) -> bool:
    """Send email using Resend API"""
    try:
        params = {
            "from": settings.MAIL_FROM,
            "to": [to],
            "subject": subject,
            "html": html_body,
        }

        if text_body:
            params["text"] = text_body

        resend.Emails.send(params)
        return True

    except Exception as e:
        logger.warning("Resend send failed: %s", e)
        return False

async def send_email_async(to: str, subject: str, html_body: str, text_body: Optional[str] = None) -> bool:
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, lambda: send_email(to, subject, html_body, text_body))

# --- Shared Styles ---
EMAIL_THEME = {
    "bg": "#f8faf9",
    "card_bg": "#ffffff",
    "primary": "#4e7a5e",
    "primary_light": "#e8efeb",
    "text": "#2d3436",
    "text_muted": "#636e72",
    "accent": "#a8c69f",
    "border": "#e1e8e4",
    "shadow": "0 10px 30px rgba(0,0,0,0.05)",
    "radius": "24px"
}

def render_welcome_html(user_email: str, app_name: str = "Paisaatracker", login_url: str = "") -> str:
    return f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to {app_name}</title>
</head>
<body style="margin:0; padding:0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: {EMAIL_THEME['bg']}; color: {EMAIL_THEME['text']};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: {EMAIL_THEME['bg']};">
    <tr>
      <td align="center" style="padding: 60px 20px;">
        <table role="presentation" width="100%" style="max-width: 500px; background: {EMAIL_THEME['card_bg']}; border-radius: {EMAIL_THEME['radius']}; box-shadow: {EMAIL_THEME['shadow']}; border: 1px solid {EMAIL_THEME['border']};">
          <tr>
            <td style="padding: 48px 40px;">
              <div style="text-align: center; margin-bottom: 32px;">
                 <span style="font-size: 24px; font-weight: 800; color: {EMAIL_THEME['primary']}; letter-spacing: -0.5px;">{app_name}</span>
              </div>
              <h1 style="margin: 0 0 16px; font-size: 28px; font-weight: 800; color: {EMAIL_THEME['text']}; letter-spacing: -0.5px;">Welcome aboard!</h1>
              <p style="margin: 0 0 32px; color: {EMAIL_THEME['text_muted']}; font-size: 16px; line-height: 1.6;">
                Hi there! Your account is ready. Start tracking your income and expenses with our new organic dashboard.
              </p>
              
              <div style="background: {EMAIL_THEME['primary_light']}; border-radius: 20px; padding: 24px; margin-bottom: 32px;">
                <h3 style="margin: 0 0 12px; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: {EMAIL_THEME['primary']};">Quick Start</h3>
                <ul style="margin: 0; padding: 0; list-style: none; font-size: 15px; color: {EMAIL_THEME['text']};">
                  <li style="margin-bottom: 10px;">✨ Add your first transaction</li>
                  <li style="margin-bottom: 10px;">📊 Explore interactive charts</li>
                  <li style="margin-bottom: 0;">🎯 Set your smart budgets</li>
                </ul>
              </div>

              <div style="text-align: center;">
                <a href="{login_url}" style="display: inline-block; padding: 16px 36px; background-color: {EMAIL_THEME['primary']}; color: #ffffff; text-decoration: none; border-radius: 16px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(78, 122, 94, 0.2);">Go to Dashboard</a>
              </div>
              
              <p style="margin: 40px 0 0; text-align: center; font-size: 14px; color: {EMAIL_THEME['text_muted']};">Happy tracking, <br/>The {app_name} Team</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""

def render_reset_password_html(reset_link: str, app_name: str = "Paisaatracker") -> str:
    return f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset your password</title>
</head>
<body style="margin:0; padding:0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: {EMAIL_THEME['bg']}; color: {EMAIL_THEME['text']};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: {EMAIL_THEME['bg']};">
    <tr>
      <td align="center" style="padding: 60px 20px;">
        <table role="presentation" width="100%" style="max-width: 500px; background: {EMAIL_THEME['card_bg']}; border-radius: {EMAIL_THEME['radius']}; box-shadow: {EMAIL_THEME['shadow']}; border: 1px solid {EMAIL_THEME['border']};">
          <tr>
            <td style="padding: 48px 40px;">
              <div style="text-align: center; margin-bottom: 32px;">
                 <span style="font-size: 24px; font-weight: 800; color: {EMAIL_THEME['primary']}; letter-spacing: -0.5px;">{app_name}</span>
              </div>
              <h1 style="margin: 0 0 16px; font-size: 28px; font-weight: 800; color: {EMAIL_THEME['text']}; letter-spacing: -0.5px;">Password Reset</h1>
              <p style="margin: 0 0 32px; color: {EMAIL_THEME['text_muted']}; font-size: 16px; line-height: 1.6;">
                We received a request to reset your password. Click the button below to secure your account.
              </p>

              <div style="text-align: center; margin-bottom: 32px;">
                <a href="{reset_link}" style="display: inline-block; padding: 16px 36px; background-color: {EMAIL_THEME['primary']}; color: #ffffff; text-decoration: none; border-radius: 16px; font-weight: 700; font-size: 16px;">Reset Password</a>
              </div>

              <div style="background: #fff9f0; border-radius: 16px; padding: 16px; text-align: center;">
                <p style="margin: 0; font-size: 13px; color: #a67c00;">
                  If you didn't request this, you can safely ignore this email. Link expires in 1 hour.
                </p>
              </div>
              
              <p style="margin: 32px 0 0; text-align: center; font-size: 12px; color: {EMAIL_THEME['text_muted']};">
                Or copy this link: <br/><a href="{reset_link}" style="color: {EMAIL_THEME['primary']}; text-decoration: none; font-weight: 600;">{reset_link}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""

def render_monthly_summary_html(
    user_email: str,
    month_name: str,
    total_income: float,
    total_expenses: float,
    net_balance: float,
    income_change: Optional[float],
    expenses_change: Optional[float],
    balance_change: Optional[float],
    category_rows: list,
    app_name: str = "Paisaatracker",
) -> str:
    def _fmt(v):
        if v is None:
            return "—"
        prefix = "▲" if v > 0 else "▼" if v < 0 else ""
        color = "#2ecc71" if (v < 0 and "expense" in str(v).lower()) or (v > 0 and "income" in str(v).lower()) else "#e74c3c"
        # Adjusted logic: for expenses, down is good (green). For income/balance, up is good.
        # But for simplicity, let's just show the change.
        return f"{prefix} {abs(v):.1f}%"

    def _money(v):
        return f"₹{abs(v):,.2f}" if v != 0 else "₹0.00"

    rows = "".join(
        f'<tr><td style="padding:16px 12px; border-bottom:1px solid {EMAIL_THEME["border"]}; font-weight: 500;">{c["category"]}</td>'
        f'<td style="padding:16px 12px; border-bottom:1px solid {EMAIL_THEME["border"]}; text-align:right; font-weight: 700; color: {EMAIL_THEME["text"]};">{_money(c["totalAmount"])}</td></tr>'
        for c in category_rows
    )
    
    return f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Monthly Summary</title>
</head>
<body style="margin:0; padding:0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: {EMAIL_THEME['bg']}; color: {EMAIL_THEME['text']};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: {EMAIL_THEME['bg']};">
    <tr>
      <td align="center" style="padding: 60px 20px;">
        <table role="presentation" width="100%" style="max-width: 600px; background: {EMAIL_THEME['card_bg']}; border-radius: {EMAIL_THEME['radius']}; box-shadow: {EMAIL_THEME['shadow']}; border: 1px solid {EMAIL_THEME['border']}; overflow: hidden;">
          <tr>
            <td style="padding: 48px 40px;">
              <div style="text-align: center; margin-bottom: 40px;">
                 <span style="font-size: 20px; font-weight: 800; color: {EMAIL_THEME['primary']}; letter-spacing: -0.5px;">{app_name}</span>
                 <h1 style="margin: 8px 0 0; font-size: 32px; font-weight: 800; letter-spacing: -1px;">{month_name} Report</h1>
                 <p style="margin: 8px 0 0; color: {EMAIL_THEME['text_muted']}; font-size: 16px;">Here's how your finances looked this month.</p>
              </div>

              <!-- Main Stats -->
              <table role="presentation" width="100%" cellspacing="0" style="margin-bottom: 40px;">
                <tr>
                  <td width="31%" style="padding: 24px 16px; background: #f0fff4; border-radius: 20px; text-align: center;">
                    <div style="font-size: 12px; font-weight: 700; color: #276749; text-transform: uppercase; margin-bottom: 8px;">Income</div>
                    <div style="font-size: 20px; font-weight: 800; color: #22543d; margin-bottom: 4px;">{_money(total_income)}</div>
                    <div style="font-size: 11px; font-weight: 600; color: #38a169;">{_fmt(income_change)}</div>
                  </td>
                  <td width="3%"></td>
                  <td width="31%" style="padding: 24px 16px; background: #fff5f5; border-radius: 20px; text-align: center;">
                    <div style="font-size: 12px; font-weight: 700; color: #9b2c2c; text-transform: uppercase; margin-bottom: 8px;">Spending</div>
                    <div style="font-size: 20px; font-weight: 800; color: #742a2a; margin-bottom: 4px;">{_money(total_expenses)}</div>
                    <div style="font-size: 11px; font-weight: 600; color: #e53e3e;">{_fmt(expenses_change)}</div>
                  </td>
                  <td width="3%"></td>
                  <td width="31%" style="padding: 24px 16px; background: {EMAIL_THEME['primary_light']}; border-radius: 20px; text-align: center;">
                    <div style="font-size: 12px; font-weight: 700; color: {EMAIL_THEME['primary']}; text-transform: uppercase; margin-bottom: 8px;">Savings</div>
                    <div style="font-size: 20px; font-weight: 800; color: {EMAIL_THEME['text']}; margin-bottom: 4px;">{_money(net_balance)}</div>
                    <div style="font-size: 11px; font-weight: 600; color: {EMAIL_THEME['primary']};">{_fmt(balance_change)}</div>
                  </td>
                </tr>
              </table>

              <h2 style="margin: 0 0 20px; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">Category Breakdown</h2>
              <table role="presentation" width="100%" cellspacing="0" style="margin-bottom: 40px;">
                {rows if rows else '<tr><td colspan="2" style="padding:24px; text-align:center; color:#999; background:#f9f9f9; border-radius:16px;">No transactions recorded this month.</td></tr>'}
              </table>

              <div style="text-align: center;">
                 <a href="{settings.FRONTEND_URL}" style="display: inline-block; padding: 16px 36px; background-color: {EMAIL_THEME['primary']}; color: #ffffff; text-decoration: none; border-radius: 16px; font-weight: 700; font-size: 16px;">View Full Details</a>
              </div>

              <p style="margin: 48px 0 0; text-align: center; font-size: 12px; color: {EMAIL_THEME['text_muted']};">
                This report was automatically generated by {app_name}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""
