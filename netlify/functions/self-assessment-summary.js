const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';
const SUPABASE_KEY = 'sb_publishable__RUy-86OViF_dqqEACwcBw_U8IgWk77';
const rules = require('../../assets/tax-rules');
const { calculate, validate, InputError } = require('./lib/assessment');
const VehicleCosts = require('../../assets/vehicle-costs');
const { csv, pdf } = require('./lib/assessment-export');
const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'application/json' };
function response(statusCode, data) {
  return { statusCode, headers, body: JSON.stringify(data) };
}
async function read(path) {
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!service) throw new Error();
  const result = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    headers: { apikey: service, Authorization: 'Bearer ' + service },
  });
  if (!result.ok) throw new Error();
  return result.json();
}
async function ledger(id, table, date, fields, period) {
  const rows = [];
  // A driver can have more expenses than PostgREST's response cap.
  while (true) {
    const page = await read(
      table +
        '?user_id=eq.' +
        id +
        '&' +
        date +
        '=gte.' +
        period.start +
        '&' +
        date +
        '=lte.' +
        period.end +
        '&select=' +
        date +
        ',' +
        fields +
        '&order=' +
        date +
        ',id&limit=500&offset=' +
        rows.length,
    );
    if (!page.length) return rows;
    rows.push(...page);
  }
}
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return response(405, { error: 'POST required.' });
  try {
    const auth = event.headers?.authorization || event.headers?.Authorization;
    if (!auth?.startsWith('Bearer ')) return response(401, { error: 'Please log in.' });
    const result = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_KEY, Authorization: auth },
    });
    const user = result.ok && (await result.json());
    if (!user?.id) return response(401, { error: 'Please log in again.' });
    const id = encodeURIComponent(user.id);
    const plans = await read('memberships?select=tier,status&user_id=eq.' + id);
    if (
      plans.length !== 1 ||
      !['self_assessment', 'mtd'].includes(plans[0].tier) ||
      plans[0].status !== 'active'
    )
      return response(403, { error: 'An active Self Assessment plan is required.' });
    let input;
    try {
      input = JSON.parse(event.body || '{}');
    } catch {
      return response(400, { error: 'Invalid request.' });
    }
    validate(input);
    try {
      const settings = await read(
        'financial_settings?select=vehicle_expense_method,track_mileage&user_id=eq.' + id,
      );
      if (settings[0] && VehicleCosts.methodOf(settings[0]) !== 'not_set')
        input = { ...input, method: VehicleCosts.worksheetMethod(settings[0]), locked: input.locked || VehicleCosts.methodOf(settings[0]) === 'simplified_mileage' };
    } catch (e) {
      // Keep the worksheet usable until the financial_settings grant is applied.
    }
    validate(input);
    const period = rules.period(input.year);
    const [takings, expenses] = await Promise.all([
      ledger(id, 'daily_takings', 'work_date', 'gross_takings', period),
      ledger(id, 'expenses', 'expense_date', 'category,amount,actual_cost_amount,tax_treatment,description', period),
    ]);
    const { rows, summary } = calculate(input, takings, expenses);
    if (!['csv', 'pdf'].includes(input.format)) return response(200, { rows, summary });
    const binary = input.format === 'pdf';
    return {
      statusCode: 200,
      headers: {
        ...headers,
        'Content-Type': binary ? 'application/pdf' : 'text/csv; charset=utf-8',
        'Content-Disposition':
          'attachment; filename="DriverTakings-' + period.label + '.' + input.format + '"',
      },
      isBase64Encoded: binary,
      body: binary ? (await pdf(rows)).toString('base64') : csv(rows),
    };
  } catch (error) {
    if (error instanceof InputError) return response(400, { error: error.message });
    return response(500, { error: 'Could not read your figures. Please retry.' });
  }
};
