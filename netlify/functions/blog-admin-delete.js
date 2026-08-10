// Founder-only: permanently delete a post by id. No soft-delete/undo --
// for a low-volume founder blog, "are you sure?" in the UI is the
// safety net, matching how the rest of this app handles destructive
// actions (e.g. disconnecting HMRC).
const {requireFounder} = require('./lib/founder-auth');

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return {statusCode: 405, body: JSON.stringify({error: 'Method not allowed'})};
  try {
    const gate = await requireFounder(event);
    if (gate.error) return gate.error;

    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!service) return {statusCode: 500, body: JSON.stringify({error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.'})};
    const headers = {apikey: service, Authorization: 'Bearer ' + service};

    const {id} = JSON.parse(event.body || '{}');
    if (!id) return {statusCode: 400, body: JSON.stringify({error: 'Missing post id.'})};

    const r = await fetch(`${SUPABASE_URL}/rest/v1/blog_posts?id=eq.${encodeURIComponent(id)}`, {method: 'DELETE', headers});
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      throw new Error(`Could not delete the post (${r.status}): ${text}`);
    }

    return {statusCode: 200, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, body: JSON.stringify({ok: true})};
  } catch (err) {
    console.error('blog-admin-delete error:', err);
    return {statusCode: 500, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({error: err.message || 'Could not delete the post.'})};
  }
};
