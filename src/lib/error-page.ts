export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>NSS SCE Panelist Deck</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 1.5rem;
        font: 15px/1.5 Inter, system-ui, -apple-system, sans-serif;
        color: #14142b;
        background:
          radial-gradient(circle at 10% 0%, rgba(86, 102, 255, 0.14), transparent 28rem),
          radial-gradient(circle at 100% 12%, rgba(247, 179, 71, 0.18), transparent 24rem),
          linear-gradient(180deg, #f8f7ff 0%, #fbfbfd 34%, #f7f6f2 100%);
      }
      .card {
        width: min(100%, 42rem);
        padding: 2rem;
        border: 1px solid rgba(255, 255, 255, 0.72);
        border-radius: 1.75rem;
        background: rgba(255, 255, 255, 0.86);
        box-shadow: 0 24px 64px rgba(19, 20, 63, 0.12);
        text-align: center;
        backdrop-filter: blur(24px) saturate(160%);
      }
      .logo {
        width: 5rem;
        height: 5rem;
        margin: 0 auto 1rem;
        border-radius: 1.25rem;
        background: linear-gradient(180deg, rgba(255,255,255,0.96), rgba(245,244,255,0.96));
        box-shadow: 0 12px 28px rgba(26, 28, 74, 0.12);
        overflow: hidden;
      }
      .logo img { width: 100%; height: 100%; object-fit: contain; padding: 0.4rem; display: block; }
      .eyebrow {
        margin: 0;
        color: #6a57e7;
        font-size: 0.68rem;
        font-weight: 800;
        letter-spacing: 0.18em;
        text-transform: uppercase;
      }
      h1 {
        margin: 0.5rem 0 0;
        font-family: Georgia, "Times New Roman", serif;
        font-size: clamp(2rem, 4vw, 3.4rem);
        letter-spacing: -0.05em;
        line-height: 1.05;
      }
      p {
        margin: 1rem 0 0;
        color: rgba(20, 20, 43, 0.68);
      }
      .actions {
        display: flex;
        gap: 0.75rem;
        justify-content: center;
        flex-wrap: wrap;
        margin-top: 1.5rem;
      }
      a, button {
        padding: 0.8rem 1.1rem;
        border-radius: 999px;
        font: inherit;
        cursor: pointer;
        text-decoration: none;
        border: 1px solid transparent;
        transition: transform 180ms ease, background 180ms ease;
      }
      a:hover, button:hover { transform: translateY(-1px); }
      .primary { background: #6a57e7; color: #fff; box-shadow: 0 14px 28px rgba(106, 87, 231, 0.18); }
      .secondary { background: #fff; color: #14142b; border-color: rgba(30, 36, 92, 0.08); }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="logo"><img src="/NSS-Logo.webp" alt="NSS SCE logo" /></div>
      <p class="eyebrow">NSS SCE panelist deck</p>
      <h1>This page didn't load</h1>
      <p>Something went wrong on our end. You can try refreshing or head back home.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Try again</button>
        <a class="secondary" href="/">Go home</a>
      </div>
    </div>
  </body>
</html>`;
}
