// Founder-only: create or update a post. id present = update, absent =
// insert. published_at is set the first time published flips true and
// left alone after that, so re-saving an already-published post doesn't
// bump its date.
const {requireFounder} = require('./lib/founder-auth');

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return {statusCode: 405, body: JSON.stringify({error: 'Method not allowed'})};
  try {
    const gate = await requireFounder(event);
    if (gate.error) return gate.error;

    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!service) return {statusCode: 500, body: JSON.stringify({error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.'})};
    const headers = {apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json', Prefer: 'return=representation'};

    const body = JSON.parse(event.body || '{}');
    const title = (body.title || '').trim();
    const bodyMarkdown = (body.body_markdown || '').trim();
    if (!title) return {statusCode: 400, body: JSON.stringify({error: 'A title is required.'})};
    if (!bodyMarkdown) return {statusCode: 400, body: JSON.stringify({error: 'The post body is empty.'})};
    const slug = slugify(body.slug || title);
    if (!slug) return {statusCode: 400, body: JSON.stringify({error: 'Could not derive a usable slug from that title.'})};
    const published = !!body.published;

    let publishedAt = body.published_at || null;
    if (published && !publishedAt) {
      // Only look up an existing row's published_at when updating -- a
      // brand new post being published for the first time just gets now().
      if (body.id) {
        const existingRes = await fetch(`${SUPABASE_URL}/rest/v1/blog_posts?id=eq.${encodeURIComponent(body.id)}&select=published_at`, {headers});
        const existing = (await existingRes.json())[0];
        publishedAt = existing?.published_at || new Date().toISOString();
      } else {
        publishedAt = new Date().toISOString();
      }
    }
    if (!published) publishedAt = null;

    const payload = {
      slug,
      title,
      excerpt: (body.excerpt || '').trim() || null,
      body_markdown: bodyMarkdown,
      published,
      published_at: publishedAt,
      updated_at: new Date().toISOString()
    };

    const url = body.id
      ? `${SUPABASE_URL}/rest/v1/blog_posts?id=eq.${encodeURIComponent(body.id)}`
      : `${SUPABASE_URL}/rest/v1/blog_posts`;
    const r = await fetch(url, {method: body.id ? 'PATCH' : 'POST', headers, body: JSON.stringify(payload)});
    const data = await r.json().catch(() => ([]));
    if (!r.ok) {
      const msg = data?.message || '';
      if (msg.includes('duplicate key') || msg.includes('blog_posts_slug_key')) {
        throw new Error(`The slug "${slug}" is already used by another post — change the slug or the title.`);
      }
      throw new Error(msg || `Could not save the post (${r.status}).`);
    }

    return {statusCode: 200, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, body: JSON.stringify({post: data[0] || null})};
  } catch (err) {
    console.error('blog-admin-save error:', err);
    return {statusCode: 500, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({error: err.message || 'Could not save the post.'})};
  }
};
