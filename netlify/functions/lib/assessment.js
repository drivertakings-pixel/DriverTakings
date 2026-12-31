const rules = require('../../../assets/tax-rules');
const vehicle = require('../../../assets/vehicle-costs');
class InputError extends Error {}
function check(condition, message = 'Check the amounts and tax year.') {
  if (!condition) throw new InputError(message);
}
function cash(value) {
  check(['number', 'string'].includes(typeof value) && /^\d{1,9}(\.\d{1,2})?$/.test(value));
  return Math.round(Number(value) * 100);
}
// SA103S box, SA103F box, replaced by simplified mileage
const motor = [12, 20, true];
const categories = {
  fuel: [12, 17, true],
  car_wash: motor,
  repairs_servicing: motor,
  tyres: motor,
  vehicle_rental: motor,
  vehicle_finance: [17, 25, true],
  insurance: motor,
  operator_platform_fees: [11, 17],
  payment_fees: [17, 26],
  phone_data: [18, 23],
  licensing: [12, 20],
  parking_tolls_business_travel: [12, 20],
  cleaning_supplies: motor,
  equipment: [19, 30],
  apps_software: [18, 23],
  advertising: [19, 24],
  professional_accountancy: [16, 28],
  training: [19, 30],
  home_working: [14, 21],
  fine_penalty: [12, 20],
  mileage: [12, 20],
  other: [19, 30],
};
const worksheetCategories = { ...categories, hire_interest: [17, 26, true] };
const names = {
  11: 'Goods and commissions',
  12: 'Vehicle and travel',
  14: 'Premises and home working',
  16: 'Professional fees',
  17: 'Interest and financial charges',
  18: 'Office costs',
  19: 'Other allowable expenses',
};
const full = {
  17: 'Goods, taxi fuel and commissions',
  20: 'Vehicle and travel',
  21: names[14],
  23: names[18],
  24: 'Advertising',
  25: 'Loan interest',
  26: 'Financial charges',
  28: names[16],
  30: 'Other expenses',
};
function validate(input) {
  check(input && Number.isInteger(input.year) && Object.hasOwn(rules.years, input.year));
  const { year, method = 'actual', miles = 0, entries = [] } = input;
  check(
    ['actual', 'mileage'].includes(method) && Number.isInteger(miles) && miles >= 0 && miles <= 1000000,
  );
  check(
    method !== 'mileage' || (input.eligible === true && miles > 0),
    'Confirm eligibility and enter business miles.',
  );
  check(!input.locked || method === 'mileage', 'Continue mileage for this vehicle.');
  check(Array.isArray(entries) && entries.length <= 13);
  const { start, end } = rules.period(year);
  const overrides = new Map();
  for (const entry of entries) {
    check(entry && typeof entry.period === 'string' && entry.values && typeof entry.values === 'object');
    const month = entry.period;
    check(
      month === 'year' ||
        (/^\d{4}-(0[1-9]|1[012])$/.test(month) &&
          month >= start.slice(0, 7) &&
          month <= end.slice(0, 7)),
    );
    for (const [category, value] of Object.entries(entry.values)) {
      check(category === 'income' || Object.hasOwn(worksheetCategories, category));
      if (!overrides.has(category)) overrides.set(category, new Map());
      const periods = overrides.get(category);
      check(
        !periods.has(month) && !(periods.size && (month === 'year' || periods.has('year'))),
        'Use annual or monthly totals for each category, never both.',
      );
      periods.set(month, cash(value));
    }
  }
  return overrides;
}
function calculate(input, takings, expenses) {
  const overrides = validate(input);
  const { year, method = 'actual', miles = 0 } = input,
    r = rules.years[year];
  const other = cash(input.other ?? 0),
    paye = cash(input.paye ?? 0),
    paid = cash(input.paid ?? 0);
  const { start, end, label } = rules.period(year);
  const warnings = new Set(),
    short = {},
    long = {},
    audit = [];
  let income = 0,
    actual = 0,
    excluded = 0,
    replaced = 0;
  function add(group, box, n) {
    group[box] = (group[box] || 0) + n;
  }
  function record(key, n, disallowed = false, manual = false) {
    if (key === 'income') {
      income += n;
      return;
    }
    if (!Object.hasOwn(worksheetCategories, key)) {
      warnings.add(
        'Unmapped cost excluded - review ' +
          String(key)
            .replace(/[^a-z0-9 _-]/gi, '')
            .slice(0, 40),
      );
      excluded += n;
      return;
    }
    const [s, f, vehicle] = worksheetCategories[key];
    if (key === 'vehicle_finance' && !manual) {
      warnings.add('Finance excluded. Enter only allowable loan interest as a worksheet total.');
      excluded += n;
      return;
    }
    if (vehicle && !disallowed) actual += n;
    if (vehicle && method === 'mileage') return;
    if (key === 'mileage' && method === 'actual') return;
    if (
      [
        'equipment',
        'training',
        'other',
        'vehicle_rental',
        'home_working',
        'phone_data',
        'licensing',
      ].includes(key) &&
      n
    )
      warnings.add('Review business share and restrictions for ' + key.replaceAll('_', ' ') + '.');
    add(long, f, n);
    if (disallowed || key === 'fine_penalty') add(long, f + 15, n);
    else add(short, s, n);
  }
  function logged(date, key, value, disallowed) {
    if (date < start || date > end) return;
    const periods = overrides.get(key);
    if (periods?.has('year') || periods?.has(date.slice(0, 7))) {
      replaced++;
      return;
    }
    record(key, cash(value), disallowed);
  }
  for (const x of takings) logged(x.work_date, 'income', x.gross_takings);
  for (const x of expenses) {
    const key = vehicle.isMileageClaim(x) ? 'mileage' : x.category;
    if (key === 'mileage' && method === 'mileage') continue;
    logged(
      x.expense_date,
      key,
      x.actual_cost_amount ?? x.amount,
      x.tax_treatment === 'non_allowable' || x.tax_treatment === 'normally_not_allowable',
    );
  }
  for (const [key, periods] of overrides)
    for (const [month, n] of periods) {
      record(key, n, false, true);
      audit.push([month + ' / ' + key.replaceAll('_', ' '), n]);
    }
  const distance = rules.mileage(year, miles);
  if (method === 'mileage') {
    add(short, 12, distance);
    add(long, 20, distance);
  }
  const sum = (group, min, max) =>
    Object.entries(group).reduce((a, [k, v]) => a + (k >= min && k <= max ? v : 0), 0);
  const costs = sum(short, 11, 19),
    grossCosts = sum(long, 17, 30),
    blocked = sum(long, 32, 45);
  const profit = income - costs,
    net = income - grossCosts;
  const { allowance, tax, ni, balance, advance } = rules.estimate(year, profit, other, paye);
  const rows = [];
  const section = (title) => rows.push([title]);
  const item = (key, n) => rows.push([key, n]);
  function boxes(group, labels) {
    for (const [box, n] of Object.entries(group)) {
      const name = labels[box] || 'Disallowed - ' + labels[box - 15];
      if (n) item(box + '  ' + name, n);
    }
  }
  section('Driver Takings  /  ' + label);
  section(
    '6 April ' +
      year +
      ' to 5 April ' +
      (year + 1) +
      '  /  ' +
      method +
      '  /  ' +
      miles +
      ' business miles',
  );
  section('Estimates only. Not tax advice. You must file your own return.');
  if (!r.confirmed)
    section('PROVISIONAL - verify all box numbers against the 2026-27 forms before filing.');
  item('Turnover', income);
  item('Allowable costs', costs);
  item('Profit after disallowances', profit);
  if (income < r.shortLimit) {
    section('SA103S  /  Short pages if eligible');
    item('9  Turnover', income);
    boxes(short, names);
    item('20  Total allowable expenses', costs);
    item(profit < 0 ? '22  Net loss' : '21  Net profit', Math.abs(profit));
    if (profit < 0) item('32  Tax loss if no adjustments', -profit);
    else {
      item('28  Net business profit if no adjustments', profit);
      item('31  Taxable profit if no adjustments', profit);
    }
  } else section('Use the full pages at this turnover.');
  section('SA103F  /  Full pages');
  item('15  Turnover', income);
  boxes(long, full);
  item('31  Total expenses', grossCosts);
  item('46  Total disallowed', blocked);
  item(net < 0 ? '48  Net loss' : '47  Net profit', Math.abs(net));
  item('61  Add back disallowed costs', blocked);
  item(
    profit < 0 ? '65  Tax loss before further adjustments' : '64  Tax profit before further adjustments',
    Math.abs(profit),
  );
  item('73  Adjusted profit if no further adjustments', Math.max(0, profit));
  item('76  Taxable profit if no further adjustments', Math.max(0, profit));
  if (profit < 0) item('77  Adjusted loss if no further adjustments', -profit);
  section('Income Tax and Class 4  /  England, Wales and Northern Ireland only');
  item('Other taxable earnings', other);
  item('Personal Allowance', allowance);
  item('Income Tax on combined income', tax);
  item('Class 4 on business profit', ni);
  item('Income Tax already deducted', paye);
  item('Payments on account already made', paid);
  item('Balance before new advances (negative means credit)', balance - paid);
  const due = year + 2;
  item('First payment on account - 31 January ' + due, advance);
  item('Total for 31 January ' + due + ' including first advance', balance - paid + advance);
  item('Second payment on account - 31 July ' + due, advance);
  section('Vehicle comparison  /  only the selected basis is included');
  item('Actual vehicle costs after exclusions', actual);
  item('Mileage if eligible', distance);
  section('Review before copying');
  section(
    replaced + ' logged ' + (replaced === 1 ? 'row' : 'rows') + ' replaced in this worksheet only.',
  );
  if (excluded) item('Costs omitted pending review', excluded);
  for (const message of warnings) section(message);
  section('Assumes one full-year trade with no further adjustments or capital allowances.');
  section('Check losses, student loans, pensions and NI limits with an accountant.');
  section('No trading allowance included. Do not combine it with expense deductions.');
  section('Use one form only. Follow HMRC rounding and eligibility instructions.');
  if (audit.length) {
    section('Worksheet totals replacing logged entries');
    rows.push(...audit);
  }
  return { rows, summary: { Profit: profit, Gross: income, Costs: costs, Tax: tax, NI: ni } };
}
module.exports = { categories, calculate, validate, InputError };
