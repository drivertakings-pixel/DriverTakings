// Founder-only: every post, drafts included, newest-updated first. Feeds
// the review/edit/publish screen at /app/founder/blog/ -- the public
// list at /blog/ reads published posts directly from Supabase instead
// (RLS already scopes that to published = true, no function needed).
const {requireFounder} = require('./lib/founder-auth');

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';

exports.handler = async (event) => {
  try {
    const gate = await requireFounder(event);
    if (gate.error) return gate.error;

    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!service) return {statusCode: 500, body: JSON.stringify({error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.'})};
    const headers = {apikey: service, Authorization: 'Bearer ' + service};

    const r = await fetch(`${SUPABASE_URL}/rest/v1/blog_posts?select=*&order=updated_at.desc`, {headers});
    if (!r.ok) throw new Error('Could not read posts (' + r.status + ').');
    const posts = await r.json();

    return {statusCode: 200, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, body: JSON.stringify({posts})};
  } catch (err) {
    console.error('blog-admin-list error:', err);
    return {statusCode: 500, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({error: err.message || 'Could not load posts.'})};
  }
};
