interface Result {
  status: string;
  credits: number;
  packName: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The small page a customer sees in their browser after paying, before going back to the app. */
export function returnPage(p: Result | null, webUrl?: string): string {
  const paid = p?.status === 'PAID';
  const [title, text] = !p
    ? [
        'We could not find that payment',
        'Return to the Tutoria app and check your credits.',
      ]
    : paid
      ? [
          'Payment received',
          `${p.credits} credits were added to your account. You can close this page and go back to the Tutoria app.`,
        ]
      : p.status === 'FAILED'
        ? [
            'Payment not completed',
            'Nothing was charged to your credits. Go back to the Tutoria app to try again.',
          ]
        : [
            'Confirming your payment',
            'This can take a minute. Go back to the Tutoria app: your credits appear as soon as the payment is confirmed.',
          ];
  const colour = paid
    ? '#1bb464'
    : p?.status === 'FAILED'
      ? '#e5484d'
      : '#0561e6';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · Tutoria</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f8ff;font-family:system-ui,sans-serif;color:#2b3a67}
main{max-width:420px;margin:24px;background:#fff;border:1px solid #dce8f8;border-radius:24px;padding:36px;text-align:center;box-shadow:0 10px 30px rgba(2,69,176,.08)}
.dot{width:64px;height:64px;border-radius:50%;background:${colour};margin:0 auto 18px}h1{color:#08185b;margin:0 0 10px;font-size:26px}p{margin:0;line-height:1.5}</style></head>
<body><main><div class="dot"></div><h1>${esc(title)}</h1><p>${esc(text)}</p>${webUrl ? `<p style="margin-top:22px"><a href="${esc(webUrl)}" style="display:inline-block;background:#0561e6;color:#fff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:999px">Back to Tutoria</a></p>` : ''}</main></body></html>`;
}
