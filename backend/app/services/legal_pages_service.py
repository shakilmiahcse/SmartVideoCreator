from __future__ import annotations

import html
from datetime import datetime, timezone
from urllib.parse import urlparse


def _base_layout(
    page_title: str,
    badge: str,
    heading: str,
    subtitle: str,
    body_html: str,
    site_origin: str,
    active_path: str,
) -> str:
    safe_origin = html.escape(site_origin.rstrip("/"))
    safe_host = html.escape(urlparse(site_origin).netloc or "studio.awcbd.org")
    updated = datetime.now(timezone.utc).strftime("%B %d, %Y")
    terms_cls = "nav-link active" if active_path == "/terms" else "nav-link"
    priv_cls = "nav-link active" if active_path == "/privacy" else "nav-link"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{html.escape(page_title)} — ReelForge Creator Studio</title>
  <meta name="description" content="{html.escape(subtitle)}" />
  <style>
    :root {{
      --bg: #080a0f;
      --card: #10141f;
      --border: #1e293b;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --accent: #c8ff00;
      --accent-dark: #0f172a;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.65;
    }}
    header {{
      border-bottom: 1px solid var(--border);
      background: #0b0e16;
      position: sticky;
      top: 0;
      z-index: 10;
    }}
    .wrap {{
      max-width: 860px;
      margin: 0 auto;
      padding: 0 20px;
    }}
    .topbar {{
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 0;
    }}
    .brand {{
      display: inline-flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: #ffffff;
      font-weight: 800;
      font-size: 15px;
    }}
    .brand-mark {{
      width: 32px;
      height: 32px;
      border-radius: 10px;
      background: var(--accent);
      color: var(--accent-dark);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 14px;
    }}
    nav {{
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }}
    .nav-link {{
      text-decoration: none;
      color: var(--muted);
      font-size: 13px;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 10px;
      border: 1px solid transparent;
    }}
    .nav-link:hover {{ color: #ffffff; border-color: var(--border); }}
    .nav-link.active {{
      background: rgba(200, 255, 0, 0.12);
      border-color: rgba(200, 255, 0, 0.4);
      color: var(--accent);
    }}
    main {{ padding: 36px 0 64px; }}
    .card {{
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 32px;
    }}
    .badge {{
      display: inline-block;
      background: rgba(200, 255, 0, 0.12);
      color: var(--accent);
      border: 1px solid rgba(200, 255, 0, 0.35);
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }}
    h1 {{
      margin: 14px 0 8px;
      font-size: 28px;
      line-height: 1.25;
      color: #ffffff;
    }}
    .meta {{
      color: var(--muted);
      font-size: 13px;
      margin-bottom: 26px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
    }}
    h2 {{
      margin: 26px 0 10px;
      font-size: 17px;
      color: #ffffff;
    }}
    p, li {{ font-size: 14px; color: #cbd5e1; }}
    ul {{ padding-left: 20px; margin: 8px 0 14px; }}
    li {{ margin-bottom: 6px; }}
    code {{
      background: #080a0f;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 12px;
      color: var(--accent);
    }}
    a.inline {{ color: var(--accent); text-decoration: none; }}
    a.inline:hover {{ text-decoration: underline; }}
    .callout {{
      background: #0a0d14;
      border: 1px solid var(--border);
      border-left: 3px solid var(--accent);
      border-radius: 12px;
      padding: 14px 16px;
      margin: 16px 0;
      font-size: 13px;
      color: #cbd5e1;
    }}
    footer {{
      border-top: 1px solid var(--border);
      padding: 22px 0;
      color: var(--muted);
      font-size: 12px;
    }}
    .foot-row {{
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
    }}
    @media (max-width: 640px) {{
      .card {{ padding: 22px 18px; }}
      h1 {{ font-size: 22px; }}
    }}
  </style>
</head>
<body>
  <header>
    <div class="wrap topbar">
      <a class="brand" href="{safe_origin}/">
        <span class="brand-mark">RF</span>
        <span>ReelForge Creator Studio</span>
      </a>
      <nav>
        <a class="{terms_cls}" href="{safe_origin}/terms">Terms of Service</a>
        <a class="{priv_cls}" href="{safe_origin}/privacy">Privacy Policy</a>
        <a class="nav-link" href="{safe_origin}/">Open Studio</a>
      </nav>
    </div>
  </header>

  <main>
    <div class="wrap">
      <article class="card">
        <span class="badge">{html.escape(badge)}</span>
        <h1>{html.escape(heading)}</h1>
        <div class="meta">
          Service URL: <code>{safe_origin}</code> &nbsp;&middot;&nbsp; Domain: <code>{safe_host}</code> &nbsp;&middot;&nbsp; Last Updated: {updated}
        </div>
        {body_html}
      </article>
    </div>
  </main>

  <footer>
    <div class="wrap foot-row">
      <span>&copy; {datetime.now(timezone.utc).year} ReelForge Creator Studio ({safe_host})</span>
      <span>
        <a class="inline" href="{safe_origin}/terms">Terms of Service</a>
        &nbsp;&middot;&nbsp;
        <a class="inline" href="{safe_origin}/privacy">Privacy Policy</a>
      </span>
    </div>
  </footer>
</body>
</html>"""


def render_privacy_policy_html(site_origin: str, contact_email: str) -> str:
    safe_email = html.escape(contact_email)
    safe_origin = html.escape(site_origin.rstrip("/"))
    body = f"""
    <p>
      ReelForge Creator Studio (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the Service&rdquo;), accessible at
      <code>{safe_origin}</code>, respects your privacy and is committed to protecting the data you connect while
      creating, approving, scheduling, and publishing short-form videos.
    </p>

    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account Information:</strong> Name, email address, hashed password, and workspace role required to authenticate authorized studio users.</li>
      <li><strong>Connected Social Account Data (OAuth 2.0):</strong> When you explicitly connect an account via OAuth, we store the channel/page identifier, public display name, profile avatar URL, and encrypted OAuth access/refresh tokens solely to publish videos you approve and retrieve channel performance metrics.</li>
      <li><strong>User Media &amp; Content:</strong> Videos, cover images, logos, scripts, captions, and scheduling preferences uploaded or generated inside your private workspace.</li>
      <li><strong>Operational Logs:</strong> Activity audit trails and publishing status logs used for troubleshooting and accountability.</li>
    </ul>

    <h2>2. Third-Party Platform Integrations &amp; API Compliance</h2>
    <p>We only access third-party platform APIs after your explicit consent and strictly within approved scopes:</p>
    <ul>
      <li><strong>TikTok (Login Kit &amp; Content Posting API):</strong> Uses <code>user.info.basic</code>, <code>video.upload</code>, and <code>video.publish</code> solely to identify your connected TikTok profile and upload or publish vertical videos that you create and explicitly approve.</li>
      <li><strong>Meta (Facebook Pages &amp; Instagram Business):</strong> Uses the official Meta Graph API to publish approved Reels to your selected Facebook Page or Instagram Business account and read basic post performance insights.</li>
      <li><strong>Google (YouTube Data API v3 &amp; Google Drive API):</strong> Uses OAuth 2.0 to upload approved YouTube Shorts, set custom video thumbnails, sync video metrics, and optionally save encrypted workspace backups to your Google Drive.</li>
      <li><strong>Telegram Bot API (Optional):</strong> Used strictly when configured by you to deliver private approval previews and receive videos or status commands from your authorized Chat IDs.</li>
    </ul>
    <div class="callout">
      <strong>Google API Limited Use Disclosure:</strong> ReelForge Creator Studio&rsquo;s use and transfer of information received from Google APIs to any other app adheres to the
      <a class="inline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
      including the Limited Use requirements.
    </div>

    <h2>3. How We Use &amp; Protect Your Data</h2>
    <ul>
      <li>We use your connected tokens and media <strong>exclusively</strong> to perform actions you initiate or schedule inside your workspace.</li>
      <li>We <strong>never sell, rent, or share</strong> your personal data, OAuth tokens, or video assets with third-party advertisers or data brokers.</li>
      <li>Credentials and tokens are stored privately in an access-controlled database, transmitted exclusively over HTTPS/TLS, and masked in the user interface.</li>
    </ul>

    <h2 id="data-deletion">4. Revoking Access &amp; Data Deletion</h2>
    <p>You stay in full control of your connected accounts and stored data at all times:</p>
    <ul>
      <li><strong>Instant Disconnect:</strong> Open <em>Settings &amp; Apps &rarr; Social Channels</em> inside ReelForge Creator Studio and click <strong>Disconnect</strong> or remove any saved account to immediately delete its stored OAuth tokens.</li>
      <li><strong>Platform-Side Revocation:</strong> You may also revoke access anytime from your TikTok, Google Security, or Facebook Business Integrations settings.</li>
      <li><strong>Full Account &amp; Data Deletion:</strong> Deleting a video removes its local media files and metadata. To request complete deletion of your account and all associated records, email <a class="inline" href="mailto:{safe_email}">{safe_email}</a> with your registered email address; all records are permanently purged within 7 business days.</li>
    </ul>

    <h2>5. Contact Us</h2>
    <p>
      For privacy inquiries, security reports, or data deletion requests, contact the workspace administrator at
      <a class="inline" href="mailto:{safe_email}">{safe_email}</a>.
    </p>
    """
    return _base_layout(
        page_title="Privacy Policy",
        badge="Legal · Privacy Policy",
        heading="Privacy Policy",
        subtitle="How ReelForge Creator Studio handles OAuth credentials, video media, and user privacy.",
        body_html=body,
        site_origin=site_origin,
        active_path="/privacy",
    )


def render_terms_of_service_html(site_origin: str, contact_email: str) -> str:
    safe_email = html.escape(contact_email)
    safe_origin = html.escape(site_origin.rstrip("/"))
    body = f"""
    <p>
      By accessing or using <strong>ReelForge Creator Studio</strong> at <code>{safe_origin}</code>, you agree to be
      bound by these Terms of Service. If you do not agree, please discontinue use of the Service.
    </p>

    <h2>1. Description of Service</h2>
    <p>
      ReelForge Creator Studio is a web-based short-form video creation, approval, scheduling, and multi-channel
      publishing tool enabling authorized creators, businesses, and teams to manage content across TikTok, YouTube Shorts,
      Facebook Page Reels, and Instagram Reels.
    </p>

    <h2>2. Account Access &amp; Responsibilities</h2>
    <ul>
      <li>Access is restricted to authorized and administrator-approved users.</li>
      <li>You are responsible for safeguarding your login credentials, API keys, and connected social media accounts.</li>
      <li>You must only connect social media pages, channels, and accounts that you own or are legally authorized to manage.</li>
    </ul>

    <h2>3. Content Ownership &amp; Acceptable Use</h2>
    <ul>
      <li><strong>100% Ownership:</strong> You retain full ownership and intellectual property rights over all scripts, logos, audio, covers, and videos uploaded to or generated within your workspace.</li>
      <li><strong>Compliance:</strong> You agree not to publish unlawful, infringing, deceptive, spam, or harmful content, and to comply with the community guidelines and developer terms of TikTok, YouTube, Facebook, and Instagram.</li>
    </ul>

    <h2>4. Third-Party Platforms &amp; APIs</h2>
    <p>
      Our integrations rely on official third-party APIs (TikTok, Google/YouTube, Meta/Facebook/Instagram, Telegram, and
      user-configured AI providers). By connecting these services, you also agree to their respective terms, including the
      <a class="inline" href="https://www.tiktok.com/legal/terms-of-service" target="_blank" rel="noreferrer">TikTok Terms of Service</a>,
      <a class="inline" href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>, and
      <a class="inline" href="https://developers.facebook.com/terms" target="_blank" rel="noreferrer">Meta Platform Terms</a>.
      We are not responsible for outages, rate limits, or policy changes made by third-party platforms.
    </p>

    <h2>5. Termination &amp; Disconnection</h2>
    <p>
      You may disconnect any social account or stop using the Service at any time. Administrators may suspend accounts
      that violate these Terms or abuse platform APIs.
    </p>

    <h2>6. Disclaimer &amp; Limitation of Liability</h2>
    <p>
      The Service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any
      kind. To the maximum extent permitted by law, we are not liable for indirect or consequential damages arising from
      scheduled publishing delays, third-party API failures, or user-generated content.
    </p>

    <h2>7. Contact</h2>
    <p>
      Questions regarding these Terms of Service may be sent to
      <a class="inline" href="mailto:{safe_email}">{safe_email}</a>.
    </p>
    """
    return _base_layout(
        page_title="Terms of Service",
        badge="Legal · Terms of Service",
        heading="Terms of Service",
        subtitle="Terms governing access to ReelForge Creator Studio and connected social publishing APIs.",
        body_html=body,
        site_origin=site_origin,
        active_path="/terms",
    )
