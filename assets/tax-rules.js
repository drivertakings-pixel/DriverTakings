// Shared by the static dashboard and Netlify. Money is integer pence.
const TaxRules = (() => {
  const common = {
    allowance: 1257000,
    taper: 10000000,
    basic: 3770000,
    higher: 12514000,
    rates: [20, 40, 45],
    lower: 1257000,
    upper: 5027000,
    mainNI: 6,
    extraNI: 2,
    advanceMin: 100000,
    withheldPercent: 80,
    miles: 10000,
    tail: 25,
    shortLimit: 9000000,
  };
  const years = {
    2025: { ...common, first: 45, confirmed: true },
    2026: { ...common, first: 55, confirmed: false },
  };
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' }).format(new Date());
  const current = (date) => Number(date.slice(0, 4)) - (date.slice(5) < '04-06' ? 1 : 0);
  const preferred = (date = today()) =>
    Number(
      Object.keys(years).find((y) => date <= Number(y) + 2 + '-01-31') || Object.keys(years).at(-1),
    );
  function period(year) {
    return {
      start: year + '-04-06',
      end: year + 1 + '-04-05',
      label: year + '-' + String(year + 1).slice(-2),
    };
  }
  function mileage(year, miles) {
    const r = years[year];
    return Math.min(miles, r.miles) * r.first + Math.max(0, miles - r.miles) * r.tail;
  }
  function estimate(year, profit, other = 0, withheld = 0) {
    const r = years[year],
      p = Math.max(0, profit),
      income = p + other;
    const allowance = Math.max(0, r.allowance - Math.floor(Math.max(0, income - r.taper) / 2));
    const taxable = Math.max(0, income - allowance);
    const tax = Math.round(
      (Math.min(taxable, r.basic) * r.rates[0] +
        Math.max(0, Math.min(taxable, r.higher) - r.basic) * r.rates[1] +
        Math.max(0, taxable - r.higher) * r.rates[2]) /
        100,
    );
    const ni = Math.round(
      (Math.max(0, Math.min(p, r.upper) - r.lower) * r.mainNI + Math.max(0, p - r.upper) * r.extraNI) /
        100,
    );
    const balance = tax + ni - withheld;
    const advance =
      balance >= r.advanceMin && withheld * 100 <= (tax + ni) * r.withheldPercent
        ? Math.floor(balance / 2)
        : 0;
    return { allowance, tax, ni, balance, advance };
  }
  return { years, today, current, preferred, period, mileage, estimate };
})();
if (typeof module !== 'undefined') module.exports = TaxRules;
