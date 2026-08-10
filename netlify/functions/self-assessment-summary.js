// Read-only Self Assessment figures for the current tax year -- turnover
// and expenses grouped into HMRC's Self Employment boxes, using the exact
// same aggregation the MTD review screen uses (hmrc-submission-preview.js),
// just for the full tax year instead of the current obligation period, and
// with no hmrc_connections/businessId lookup -- that's an MTD-only concern.
// This prepares the figures; it never talks to HMRC and has no submit step.

const {computeCumulativeTotals, taxStart, today} = require('./lib/hmrc-cumulative-totals');

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';
const SUPABASE_KEY = 'sb_publishable__RUy-86OViF_dqqEACwcBw_U8IgWk77';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return {statusCode: 405, body: JSON.stringify({error: 'Method not allowed'})};
  try {
    const auth = event.headers.authorization || event.headers.Authorization || '';
    if (!auth.startsWith('Bearer ')) return {statusCode: 401, body: JSON.stringify({error: 'Please log in.'})};
    const token = auth.slice(7);
    const u = await fetch(SUPABASE_URL + '/auth/v1/user', {headers: {apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token}});
    if (!u.ok) return {statusCode: 401, body: JSON.stringify({error: 'Your login session could not be verified.'})};
    const user = await u.json();

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return {statusCode: 500, body: JSON.stringify({error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.'})};

    const todayStr = today();
    const periodStart = taxStart(todayStr);
    const periodEnd = todayStr;

    const totals = await computeCumulativeTotals(user.id, periodStart, periodEnd);

    return {statusCode: 200, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, body: JSON.stringify(totals)};
  } catch (err) {
    console.error('self-assessment-summary error:', err);
    return {statusCode: 500, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({error: err.message || 'Could not compute your Self Assessment figures.'})};
  }
};
