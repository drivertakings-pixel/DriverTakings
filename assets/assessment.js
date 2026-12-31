(() => {
  const form = $('worksheet');
  const fields = {
    income: 'Gross income including tips',
    ...expenseMap,
    hire_interest: 'Hire purchase or lease interest',
    vehicle_finance: 'Allowable finance interest only',
    operator_platform_fees: 'Platform / operator commission',
  };
  const helper = {
    fares: 'Gross fares',
    cash: 'Extra cash trips',
    tips: 'Extra tips',
    charges: 'Extra passenger charges',
    commission: 'Total commission',
    fees: 'Total parking, tolls and airport costs',
  };
  const extra = {
    other: 'Taxable employment or similar income before PAYE',
    paye: 'Income Tax deducted at source',
    paid: 'Payments on account made for this year',
  };
  const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  let entries = {},
    drafts = {},
    version = 0;
  const year = () => Number($('year').value);
  const key = () => 'dt-worksheet-v1-' + DT.user.id + '-' + year();
  function inputs(group, labels) {
    for (const [name, label] of Object.entries(labels)) {
      const el = document.createElement('label'),
        input = document.createElement('input');
      Object.assign(input, {
        type: 'number',
        id: group + '-' + name,
        min: '0',
        max: '999999999.99',
        step: '0.01',
        placeholder: '£',
      });
      el.append(label, input);
      $(group).append(el);
    }
  }
  function values(group) {
    return Object.fromEntries(
      [...$(group).querySelectorAll('input')]
        .filter((el) => el.value !== '')
        .map((el) => [el.id.slice(group.length + 1), el.value]),
    );
  }
  function fill(group, values) {
    for (const el of $(group).querySelectorAll('input'))
      el.value = values[el.id.slice(group.length + 1)] ?? '';
  }
  function showPeriod() {
    fill('amounts', entries[$('period').value] || {});
    fill('helper', {});
    $('edited').textContent = Object.keys(entries).length
      ? 'Edited periods · ' + Object.keys(entries).join(', ')
      : '';
  }
  function snapshot() {
    return {
      year: year(),
      method: $('method').value,
      eligible: $('eligible').checked,
      locked: $('locked').checked,
      miles: Number($('miles').value),
      ...values('extra'),
      entries: Object.entries(entries).map(([period, values]) => ({ period, values })),
    };
  }
  function change() {
    version++;
    $('result').hidden = true;
    $('overview').hidden = true;
    $('saMessage').textContent = '';
    const period = $('period').value,
      amounts = values('amounts');
    if (Object.keys(amounts).length) entries[period] = amounts;
    else delete entries[period];
    $('edited').textContent = Object.keys(entries).length
      ? 'Edited periods · ' + Object.keys(entries).join(', ')
      : '';
    if ($('locked').checked) $('method').value = 'mileage';
    $('method').disabled = $('locked').checked;
    drafts[year()] = snapshot();
    if ($('save').checked) localStorage.setItem(key(), JSON.stringify(drafts[year()]));
    else localStorage.removeItem(key());
  }
  function switchYear() {
    version++;
    $('result').hidden = true;
    $('overview').hidden = true;
    const y = year(),
      saved = localStorage.getItem(key()),
      d = drafts[y] || JSON.parse(saved || '{}');
    $('save').checked = !!saved;
    $('period').replaceChildren(new Option('Whole tax year', 'year'));
    for (let i = 0; i <= 12; i++) {
      const date = new Date(Date.UTC(y, 3 + i, 1));
      const month = date.toLocaleDateString('en-GB', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
      $('period').add(
        new Option((i === 0 ? '6–30 ' : i === 12 ? '1–5 ' : '') + month, date.toISOString().slice(0, 7)),
      );
    }
    entries = Object.fromEntries((d.entries || []).map((x) => [x.period, x.values]));
    fill('extra', d);
    for (const name of ['eligible', 'locked']) $(name).checked = !!d[name];
    const savedMethod = VehicleCosts.methodOf(DT.settings);
    $('method').value =
      savedMethod === 'not_set' ? d.method || 'actual' : VehicleCosts.worksheetMethod(DT.settings);
    if ($('locked').checked) $('method').value = 'mileage';
    $('method').disabled = !!d.locked;
    $('miles').value = d.miles || '';
    const r = TaxRules.years[y];
    $('rate').textContent =
      r.first +
      'p per mile for the first 10,000 business miles, then ' +
      r.tail +
      'p. Mileage replaces running and hire costs.';
    showPeriod();
    request();
  }
  function render({ rows, summary }) {
    $('overview').hidden = false;
    $('basis').textContent =
      TaxRules.period(year()).label +
      ' · ' +
      ($('method').value === 'actual' ? 'Actual costs' : 'Simplified mileage') +
      ' · ' +
      (TaxRules.years[year()].confirmed ? 'Check before filing' : 'Provisional form boxes');
    for (const field of ['Profit', 'Gross', 'Costs', 'Tax', 'NI'])
      $('annual' + field).textContent = currency.format(summary[field] / 100);
    $('figures').replaceChildren();
    for (const [label, n] of rows) {
      const el = document.createElement(n === undefined ? 'p' : 'div');
      el.textContent = label;
      if (n !== undefined) {
        el.className = 'record';
        const amount = document.createElement('strong');
        amount.textContent = currency.format(n / 100);
        el.append(amount);
      } else el.className = 'notice';
      $('figures').append(el);
    }
    $('result').hidden = false;
  }
  async function request(format) {
    const id = ++version,
      input = snapshot();
    $('saMessage').textContent = 'Preparing figures…';
    try {
      const {
        data: { session },
      } = await sb.auth.getSession();
      if (session?.user.id !== DT.user.id) throw Error('Please sign in again.');
      const result = await fetch('/.netlify/functions/self-assessment-summary', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, format }),
      });
      const data = result.ok && format ? await result.blob() : await result.json();
      if (id !== version) return;
      if (!result.ok) throw Error(data.error);
      $('saMessage').textContent = '';
      if (!format) return render(data);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data);
      a.download = 'DriverTakings-' + TaxRules.period(input.year).label + '.' + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      if (id === version) $('saMessage').textContent = e.message;
    }
  }
  async function start() {
    if (!(await DTApp.load())) return;
    DTApp.setActive('tax');
    const summary = DTApp.taxBreakdown(DTApp.periods().year);
    for (const field of ['gross', 'costs', 'tax', 'ni', 'keep'])
      $(field).textContent = money(summary[field]);
    const cmp = DTApp.yearVehicleComparison();
    $('cmpMileage').textContent = money(cmp.mileage);
    $('cmpActual').textContent = money(cmp.actual);
    $('cmpDiff').textContent = money(cmp.difference);
    $('cmpNote').textContent =
      (cmp.difference > 0
        ? 'Logged mileage claims are higher than logged actual vehicle costs by ' + money(cmp.difference) + '.'
        : cmp.difference < 0
          ? 'Logged actual vehicle costs are higher than logged mileage claims by ' + money(-cmp.difference) + '.'
          : 'Logged mileage claims and actual vehicle costs currently match.') +
      ' Saved method: ' +
      (DTApp.vehicleMethod() === 'simplified_mileage'
        ? 'simplified mileage.'
        : DTApp.vehicleMethod() === 'actual_costs'
          ? 'actual vehicle costs.'
          : 'not set.');
    if (!['self_assessment', 'mtd'].includes(DT.membership.tier)) {
      $('saGate').hidden = false;
      $('upSA').onclick = () => DTApp.startCheckout('self_assessment').catch((e) => alert(e.message));
      return;
    }
    $('basic').hidden = true;
    form.hidden = false;
    inputs('amounts', fields);
    inputs('helper', helper);
    inputs('extra', extra);
    for (const y of Object.keys(TaxRules.years).map(Number)) {
      $('year').add(
        new Option(TaxRules.period(y).label + ' · 6 April ' + y + ' to 5 April ' + (y + 1), y),
      );
    }
    $('year').value = TaxRules.preferred();
    $('year').onchange = switchYear;
    $('period').onchange = showPeriod;
    form.oninput = (e) => {
      if (e.target.closest('#helper')) {
        version++;
        $('result').hidden = $('overview').hidden = true;
        $('saMessage').textContent = 'Apply the helper to include these amounts.';
      } else if (!['period', 'year'].includes(e.target.id)) change();
    };
    $('method').onchange = () => {
      DTApp.saveVehicleMethod($('method').value).catch((e) => {
        $('saMessage').textContent = e.message;
      });
    };
    $('locked').onchange = () => {
      if ($('locked').checked)
        DTApp.saveVehicleMethod('mileage').catch((e) => {
          $('saMessage').textContent = e.message;
        });
    };
    $('apply').onclick = () => {
      if (!form.reportValidity()) return;
      const raw = values('helper');
      if (!Object.keys(raw).length) return;
      const p = (name) => Math.round(Number(raw[name] || 0) * 100);
      const amounts = values('amounts');
      if (['fares', 'cash', 'tips', 'charges'].some((k) => k in raw))
        amounts.income = (p('fares') + p('cash') + p('tips') + p('charges')) / 100;
      if ('commission' in raw) amounts.operator_platform_fees = raw.commission;
      if ('fees' in raw) amounts.parking_tolls_business_travel = raw.fees;
      fill('amounts', amounts);
      fill('helper', {});
      change();
      $('amounts-income').focus();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (Object.keys(values('helper')).length) {
        $('saMessage').textContent = 'Apply or clear the platform amounts first.';
        return;
      }
      try {
        await DTApp.saveVehicleMethod($('method').value);
      } catch (err) {
        $('saMessage').textContent = err.message;
        return;
      }
      request();
    };
    for (const format of ['pdf', 'csv']) $(format).onclick = () => request(format);
    switchYear();
  }
  start().catch(() => {
    document.querySelector('main').textContent =
      'Could not load your tax position. Please reload or sign in again.';
  });
})();
