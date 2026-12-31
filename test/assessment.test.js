const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../assets/tax-rules');
const report = (...args) => calculate(...args).rows;
const { categories, calculate } = require('../netlify/functions/lib/assessment');
const VehicleCosts = require('../assets/vehicle-costs');
const { CATEGORY_MAP } = require('../netlify/functions/lib/hmrc-category-map');
const { handler } = require('../netlify/functions/self-assessment-summary');
const fs = require('node:fs');
const row = (rows, key) => rows.find(([k]) => k.startsWith(key))?.[1];
const sale = (gross_takings, work_date = '2025-04-06') => ({ work_date, gross_takings });
const cost = (category, amount, expense_date = '2025-04-06') => ({ category, amount, expense_date });
for (const year of [2025, 2026]) {
  test(year + ' published Income Tax and Class 4 bands, amounts in pence', () => {
    // £30,000: 17,430 at 20% and 6%. £60,000: 37,700 at 20% and 6%, 9,730 at 40% and 2%.
    for (const [profit, tax, ni, advance] of [
      [10000, 0, 0, 0],
      [12570, 0, 0, 0],
      [30000, 348600, 104580, 226590],
      [60000, 1143200, 245660, 694430],
      [130000, 4470300, 385660, 2427980],
    ]) {
      const d = rules.estimate(year, profit * 100);
      assert.deepEqual([d.tax, d.ni, d.advance], [tax, ni, advance]);
    }
    assert.equal(rules.estimate(year, 11000000).allowance, 757000);
    const d = rules.estimate(year, 1000000, 2000000, 148600);
    assert.deepEqual([d.tax, d.ni, d.balance], [348600, 0, 200000]);
  });
  test(year + ' payments on account thresholds and prior payments', () => {
    // £5,000 income tax on £37,570 salary. Exactly 80% deducted leaves £1,000.
    assert.equal(rules.estimate(year, 0, 3757000, 400000).advance, 50000);
    assert.equal(rules.estimate(year, 0, 4257000, 490000).advance, 0);
    assert.equal(rules.estimate(year, 0, 1756900).advance, 0);
    const rows = report(
      { year, paid: 3000, entries: [{ period: 'year', values: { income: 30000 } }] },
      [],
      [],
    );
    assert.equal(row(rows, 'Total for 31 January ' + (year + 2)), 379770);
    assert.equal(row(rows, 'Second payment'), 226590);
  });
  test(year + ' BIM75005 12,000 miles and incompatible claims', () => {
    const input = { year, method: 'mileage', miles: 12000, eligible: true };
    const rows = report(
      input,
      [],
      ['fuel', 'vehicle_rental', 'insurance', 'tyres', 'licensing', 'parking_tolls_business_travel'].map(
        (k) => cost(k, 100, year + '-04-06'),
      ),
    );
    assert.equal(row(rows, 'Allowable costs'), year === 2025 ? 520000 : 620000);
    assert.throws(() => report({ ...input, eligible: false }, [], []));
    assert.throws(() => report({ ...input, method: 'actual', locked: true }, [], []));
  });
}
test('April boundaries, January deadline and provisional forms', () => {
  assert.equal(rules.current('2026-04-05'), 2025);
  assert.equal(rules.current('2026-04-06'), 2026);
  assert.equal(rules.preferred('2027-01-31'), 2025);
  assert.equal(rules.preferred('2027-02-01'), 2026);
  const sales = [sale(100, '2025-04-05'), sale(50), sale(10, '2026-04-05'), sale(2, '2026-04-06')];
  assert.equal(row(report({ year: 2025 }, sales, []), '9  '), 6000);
  assert.equal(row(report({ year: 2026 }, sales, []), '15  '), 200);
  assert.match(JSON.stringify(report({ year: 2026 }, [], [])), /PROVISIONAL/);
});
test('manual totals replace matching records only, across split Aprils', () => {
  const entries = [{ period: '2025-04', values: { income: 1000, operator_platform_fees: 150 } }];
  const rows = report(
    { year: 2025, entries },
    [sale(850), sale(100, '2026-04-01')],
    [cost('operator_platform_fees', 150)],
  );
  assert.equal(row(rows, 'Profit after'), 95000);
  assert.equal(row(rows, '17  Goods'), 15000);
  assert.throws(() =>
    report({ year: 2025, entries: [...entries, { period: 'year', values: { income: 1000 } }] }, [], []),
  );
  assert.throws(() => report({ year: 2025, entries: [...entries, ...entries] }, [], []));
});
test('all app categories mapped, full expenses reconcile to short, review exclusions', () => {
  assert.deepEqual(Object.keys(categories).sort(), Object.keys(CATEGORY_MAP).sort());
  const map = fs.readFileSync('assets/app.js', 'utf8').match(/const expenseMap=\{(.*?)\}/)[1];
  assert.deepEqual(
    [...map.matchAll(/(\w+):'/g)].map((m) => m[1]).sort(),
    Object.keys(categories).sort(),
  );
  const rows = report(
    { year: 2025 },
    [sale(1000)],
    [
      cost('fuel', 100),
      cost('operator_platform_fees', 20),
      cost('fine_penalty', 50),
      cost('vehicle_finance', 500),
      cost('unknown', 15),
      { ...cost('phone_data', 30), tax_treatment: 'non_allowable' },
    ],
  );
  for (const [key, value] of [
    ['11  ', 20],
    ['12  ', 100],
    ['17  ', 120],
    ['31  Total expenses', 200],
    ['35  ', 50],
    ['38  ', 30],
    ['46  ', 80],
    ['47  ', 800],
    ['64  ', 880],
    ['21  Net', 880],
  ])
    assert.equal(row(rows, key), value * 100);
  assert.match(JSON.stringify(rows), /Unmapped cost/);
  assert.equal(row(report({ year: 2025 }, [sale(90000)], []), '9  '), undefined);
});
test('server verifies user, active plan, year, user-scoped pagination and both exports', async (t) => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake';
  let plan,
    requests = [];
  t.mock.method(global, 'fetch', async (url) => {
    requests.push(url);
    if (url.includes('/auth/')) return Response.json({ id: 'alice' });
    assert.match(url, /user_id=eq.alice/);
    if (url.includes('memberships')) return Response.json(plan);
    if (url.includes('financial_settings')) return Response.json([]);
    assert.match(url, /gte.2025-04-06.*lte.2026-04-05/);
    return Response.json(url.includes('daily_takings') && !url.includes('offset=1') ? [sale(100)] : []);
  });
  const call = (format, year = 2025) =>
    handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer fake' },
      body: JSON.stringify({ year, user_id: 'bob', tier: 'self_assessment', format }),
    });
  assert.equal((await handler({ httpMethod: 'POST' })).statusCode, 401);
  for (plan of [
    [],
    [{ tier: 'free', status: 'active' }],
    [{ tier: 'business', status: 'active' }],
    [{ tier: 'self_assessment', status: 'inactive' }],
  ]) {
    for (const format of ['csv', 'pdf', undefined]) assert.equal((await call(format)).statusCode, 403);
  }
  assert.ok(requests.every((u) => !u.includes('daily_takings') && !u.includes('expenses')));
  plan = [{ tier: 'self_assessment', status: 'active' }];
  assert.equal((await call('pdf', 2024)).statusCode, 400);
  assert.match((await call('csv')).body, /"Turnover",100.00/);
  assert.ok(requests.some((x) => x.includes('offset=1')));
  plan = [{ tier: 'mtd', status: 'active' }];
  assert.equal(Buffer.from((await call('pdf')).body, 'base64').toString('ascii', 0, 4), '%PDF');
});
test('loss and finance handling and restricted turnover', () => {
  const entries = [
    { period: 'year', values: { income: 200, vehicle_finance: 100, hire_interest: 400 } },
  ];
  const rows = report({ year: 2025, entries }, [], [cost('vehicle_finance', 1000)]);
  assert.equal(row(rows, '25  '), 10000);
  assert.equal(row(rows, '26  '), 40000);
  assert.equal(row(rows, '32  Tax loss'), 30000);
  assert.equal(row(rows, '77  Adjusted'), 30000);
  const mileage = report({ year: 2025, entries, miles: 100, eligible: true, method: 'mileage' }, [], []);
  assert.equal(row(mileage, 'Allowable costs'), 4500);
});
test('saved vehicle method keeps reference costs without double counting', () => {
  assert.equal(VehicleCosts.methodOf({ vehicle_expense_method: 'simplified_mileage', track_mileage: true }), 'simplified_mileage');
  assert.equal(
    VehicleCosts.isMileageClaim({ category: 'other', description: 'Flat-rate mileage allowance (928 business miles)' }),
    true,
  );
  assert.equal(VehicleCosts.countsInTotals({ category: 'fuel' }, 'simplified_mileage'), false);
  assert.equal(VehicleCosts.countsInTotals({ category: 'licensing' }, 'simplified_mileage'), true);
  assert.equal(VehicleCosts.referenceLabel({ category: 'licensing' }, 'simplified_mileage'), '');
  assert.equal(VehicleCosts.countsInTotals({ category: 'mileage', amount: 10 }, 'actual_costs'), false);
  assert.equal(VehicleCosts.referenceLabel({ category: 'fuel' }, 'simplified_mileage'), 'Not counted - covered by mileage');
  assert.equal(VehicleCosts.comparisonSentence({ mileage: 45, actual: 120, difference: -75 }), 'Actual car costs would claim £75.00 more this year.');
  assert.equal(VehicleCosts.methodLabel('simplified_mileage'), 'Mileage rate');
  const expenses = [
    cost('fuel', 80),
    cost('tyres', 40),
    { ...cost('other', 45), description: 'Flat-rate mileage allowance (100 business miles)' },
    cost('parking_tolls_business_travel', 10),
  ];
  const actual = report({ year: 2025 }, [sale(1000)], expenses);
  assert.equal(row(actual, 'Allowable costs'), 13000);
  const mileage = report({ year: 2025, method: 'mileage', miles: 100, eligible: true }, [sale(1000)], expenses);
  assert.equal(row(mileage, 'Allowable costs'), 5500);
  const cmp = VehicleCosts.yearComparison(expenses, '2025-04-06', '2026-04-05');
  assert.deepEqual(cmp, { mileage: 45, actual: 120, difference: -75 });
});
test('fines use the database normally_not_allowable treatment', () => {
  const rows = report({ year: 2025 }, [sale(200)], [{ ...cost('fine_penalty', 50), tax_treatment: 'normally_not_allowable' }]);
  assert.equal(row(rows, 'Allowable costs'), 0);
  assert.equal(row(rows, '46  '), 5000);
});
test('completed Stripe checkout cannot reactivate cancelled subscription', async (t) => {
  const { handler } = require('../netlify/functions/confirm-checkout-session');
  t.mock.method(global, 'fetch', async (url) => {
    if (url.includes('/auth/')) return Response.json({ id: 'sample' });
    assert.ok(url.includes('checkout/sessions/cs_fake?expand[]=subscription'));
    return Response.json({
      client_reference_id: 'sample',
      status: 'complete',
      metadata: { drivertakings_plan: 'self_assessment' },
      subscription: { status: 'canceled' },
    });
  });
  const r = await handler({
    httpMethod: 'POST',
    headers: { authorization: 'Bearer example' },
    body: '{"session_id":"cs_fake"}',
  });
  assert.equal(r.statusCode, 409);
});
