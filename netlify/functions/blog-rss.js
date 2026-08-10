// Public, no auth. Standard RSS 2.0 feed of the most recent published
// posts. Reached via the /blog/rss.xml redirect in netlify.toml.
const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';

function escapeXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

exports.handler = async () => {
  try {
    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!service) return {statusCode: 500, body: 'SUPABASE_SERVICE_ROLE_KEY is not configured.'};

    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/blog_posts?published=eq.true&select=slug,title,excerpt,published_at&order=published_at.desc&limit=20`,
      {headers: {apikey: service, Authorization: 'Bearer ' + service}}
    );
    const posts = r.ok ? await r.json() : [];

    const items = posts.map(p => `<item>
<title>${escapeXml(p.title)}</title>
<link>https://drivertakings.co.uk/blog/${escapeXml(p.slug)}</link>
<guid>https://drivertakings.co.uk/blog/${escapeXml(p.slug)}</guid>
<pubDate>${p.published_at ? new Date(p.published_at).toUTCString() : ''}</pubDate>
<description>${escapeXml(p.excerpt || '')}</description>
</item>`).join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>DriverTakings Blog</title>
<link>https://drivertakings.co.uk/blog/</link>
<description>Founder updates from DriverTakings — on the road, same as you.</description>
<language>en-gb</language>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
</channel>
</rss>`;

    return {statusCode: 200, headers: {'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600'}, body: xml};
  } catch (err) {
    console.error('blog-rss error:', err);
    return {statusCode: 500, headers: {'Content-Type': 'text/plain'}, body: 'Could not build the feed.'};
  }
};
