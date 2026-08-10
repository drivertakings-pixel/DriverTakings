// Shared founder-only gate. Originally inline in founder-metrics.js;
// pulled out once the blog admin functions needed the exact same check
// a further three times. A hardcoded email rather than an is_admin
// flag/role on a table -- this is a one-person business, and a flag is
// one more thing that could be misconfigured or granted wrong. See
// founder-metrics.js's original comment for the full reasoning.
const FOUNDER_EMAIL = 'daveh11798@gmail.com';

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';
const SUPABASE_KEY = 'sb_publishable__RUy-86OViF_dqqEACwcBw_U8IgWk77';

// Verifies the bearer token and checks the email. Returns {user} on
// success, or {error: {statusCode, body}} on failure -- callers just
// need `if (result.error) return result.error;`.
async function requireFounder(event) {
  const auth = event.headers.authorization || event.headers.Authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return {error: {statusCode: 401, body: JSON.stringify({error: 'Please log in.'})}};
  }
  const token = auth.slice(7);
  const u = await fetch(SUPABASE_URL + '/auth/v1/user', {headers: {apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token}});
  if (!u.ok) {
    return {error: {statusCode: 401, body: JSON.stringify({error: 'Your login session could not be verified.'})}};
  }
  const user = await u.json();
  if ((user.email || '').toLowerCase() !== FOUNDER_EMAIL) {
    return {error: {statusCode: 403, body: JSON.stringify({error: 'Not authorised.'})}};
  }
  return {user};
}

module.exports = {requireFounder, FOUNDER_EMAIL};
