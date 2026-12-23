// Public, no auth. Server-renders a full HTML document for one published
// post so shared links get a real title/description/image in link
// previews (Twitter/Slack/WhatsApp-style unfurlers generally don't run
// JS, so a client-rendered page would show nothing useful there).
// Reached via the /blog/* redirect in netlify.toml, which passes the
// path as ?slug=.
//
// Deliberate deviation from a plain "return 200 either way" pattern:
// a missing/unpublished slug returns a real 404 status. A friendly
// styled body either way, but a 200 on a not-found page is a "soft 404"
// that confuses search engines into indexing it as real content.
//
// The markdown-lite renderer below (mdLite/mdInline/escapeHtml) is
// intentionally duplicated in app/founder/blog/index.html for its live
// preview -- same reasoning as hmrc-category-map.js's server/browser
// duplication: no shared-module path between Functions and the
// un-bundled browser code in this repo.

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';
const {escapeHtml, mdLite} = require('./lib/markdown-lite');

function page({title, description, canonical, bodyHtml, dateLine}) {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#07090d">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icons/favicon-32.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<title>${escapeHtml(title)} — DriverTakings</title>
<meta property="og:type" content="article">
<meta property="og:site_name" content="DriverTakings">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
<meta property="og:image" content="https://drivertakings.co.uk/drivertakings-logo.png">
<style>
:root{--bg:#07090d;--panel:#111827;--ink:#f8fafc;--muted:#aeb5c0;--line:#2a3545;--gold:#fbbf24;--shadow:0 18px 55px rgba(0,0,0,.28)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
a{color:var(--gold);text-decoration:none}
a:hover{text-decoration:underline}
.shell{width:min(700px,92vw);margin:auto}
.brand-logo{width:52px;height:52px;object-fit:cover;border-radius:12px}
.topbar{display:flex;align-items:center;gap:12px;padding:18px 0}
.eyebrow{font-size:.72rem;letter-spacing:.13em;text-transform:uppercase;color:var(--gold);font-weight:900}
h1{font-size:2.1rem;letter-spacing:-.03em;margin:6px 0 4px;line-height:1.15}
h2{font-size:1.35rem;margin:28px 0 8px}
h3{font-size:1.1rem;margin:22px 0 6px}
p,li{line-height:1.7;color:#dbe3ec}
ul{padding-left:22px}
.muted{color:var(--muted);font-size:.86rem}
.card{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:26px 28px;box-shadow:var(--shadow);margin:20px 0}
footer{padding:34px 0;color:#7f8a98;text-align:center;font-size:.76rem}
footer a{color:#7f8a98}
</style>
<script src="/assets/cookie-consent.js"></script>
</head>
<body>
<div class="shell">
<header class="topbar">
  <a href="/" aria-label="DriverTakings home"><img class="brand-logo" src="/drivertakings-logo.png" alt="DriverTakings"></a>
</header>
<main>
  <div class="eyebrow"><a href="/blog/">← DriverTakings blog</a></div>
  <h1>${escapeHtml(title)}</h1>
  <p class="muted">${escapeHtml(dateLine)}</p>
  <div class="card">
    ${bodyHtml}
  </div>
</main>
<footer>DriverTakings · <a href="/blog/">Blog</a> · <a href="/faq/">FAQ</a> · <a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a></footer>
</div>
</body></html>`;
}

exports.handler = async (event) => {
  try {
    const slug = (event.queryStringParameters && event.queryStringParameters.slug || '').replace(/\/+$/, '');
    const canonical = `https://drivertakings.co.uk/blog/${slug}`;

    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!slug || !service) {
      return {
        statusCode: 404,
        headers: {'Content-Type': 'text/html; charset=utf-8'},
        body: page({title: 'Post not found', description: 'This post could not be found.', canonical, dateLine: '', bodyHtml: '<p>We couldn\'t find that post — it may have been unpublished or the link is wrong. <a href="/blog/">See all posts</a>.</p>'})
      };
    }

    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/blog_posts?slug=eq.${encodeURIComponent(slug)}&published=eq.true&select=*`,
      {headers: {apikey: service, Authorization: 'Bearer ' + service}}
    );
    const rows = r.ok ? await r.json() : [];
    const post = rows[0];

    if (!post) {
      return {
        statusCode: 404,
        headers: {'Content-Type': 'text/html; charset=utf-8'},
        body: page({title: 'Post not found', description: 'This post could not be found.', canonical, dateLine: '', bodyHtml: '<p>We couldn\'t find that post — it may have been unpublished or the link is wrong. <a href="/blog/">See all posts</a>.</p>'})
      };
    }

    const dateLine = post.published_at ? new Date(post.published_at).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}) : '';
    const description = (post.excerpt || post.body_markdown || '').slice(0, 155);

    return {
      statusCode: 200,
      headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300'},
      body: page({title: post.title, description, canonical, dateLine, bodyHtml: mdLite(post.body_markdown)})
    };
  } catch (err) {
    console.error('blog-post-page error:', err);
    return {
      statusCode: 500,
      headers: {'Content-Type': 'text/html; charset=utf-8'},
      body: page({title: 'Something went wrong', description: 'This post could not be loaded.', canonical: 'https://drivertakings.co.uk/blog/', dateLine: '', bodyHtml: '<p>Something went wrong loading this post. <a href="/blog/">See all posts</a>.</p>'})
    };
  }
};
