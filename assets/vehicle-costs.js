// Shared by the dashboard, costs list, tax pages and Netlify functions.
// financial_settings.vehicle_expense_method is the source of truth.
const VehicleCosts = (() => {
  const running = [
    'fuel',
    'car_wash',
    'repairs_servicing',
    'tyres',
    'vehicle_rental',
    'vehicle_finance',
    'insurance',
    'licensing',
    'cleaning_supplies',
  ];
  const mileageNote = /flat-rate mileage|simplified mileage|mileage allowance/i;
  function amount(x) {
    return Number(x?.actual_cost_amount ?? x?.amount ?? 0);
  }
  function isMileageClaim(x) {
    if (!x) return false;
    if (x.category === 'mileage') return true;
    return x.category === 'other' && mileageNote.test(String(x.description || ''));
  }
  function isVehicleRunning(x) {
    return running.includes(x?.category);
  }
  function methodOf(settings) {
    const method = settings?.vehicle_expense_method;
    if (method === 'simplified_mileage' || settings?.track_mileage) return 'simplified_mileage';
    if (method === 'actual_costs') return 'actual_costs';
    return 'not_set';
  }
  function worksheetMethod(settings) {
    return methodOf(settings) === 'simplified_mileage' ? 'mileage' : 'actual';
  }
  function settingsMethod(worksheet) {
    return worksheet === 'mileage' ? 'simplified_mileage' : 'actual_costs';
  }
  function countsInTotals(x, method) {
    if (method === 'simplified_mileage') return !isVehicleRunning(x);
    if (method === 'actual_costs') return !isMileageClaim(x);
    return true;
  }
  function methodLabel(method) {
    if (method === 'simplified_mileage' || method === 'mileage') return 'Mileage rate';
    if (method === 'actual_costs' || method === 'actual') return 'Actual car costs';
    return 'Not chosen yet';
  }
  function referenceLabel(x, method) {
    if (method === 'simplified_mileage' && isVehicleRunning(x))
      return 'Not counted - covered by mileage';
    if (method === 'actual_costs' && isMileageClaim(x))
      return 'Not counted - using actual car costs';
    if (x?.category === 'fine_penalty') return 'Not counted';
    return '';
  }
  function comparisonSentence(cmp) {
    const gap = Math.abs(Number(cmp?.difference) || 0);
    const money = '£' + gap.toFixed(2);
    if (!cmp || (cmp.mileage === 0 && cmp.actual === 0))
      return 'Add your mileage and car costs to see which claims more.';
    if (cmp.difference > 0) return 'Mileage rate would claim ' + money + ' more this year.';
    if (cmp.difference < 0) return 'Actual car costs would claim ' + money + ' more this year.';
    return 'Mileage rate and actual car costs currently claim the same this year.';
  }
  function isDisallowed(x) {
    return (
      x?.tax_treatment === 'non_allowable' ||
      x?.tax_treatment === 'normally_not_allowable' ||
      ['fine_penalty', 'vehicle_finance'].includes(x?.category)
    );
  }
  function yearComparison(expenses, start, end) {
    let mileage = 0,
      actual = 0;
    for (const x of expenses || []) {
      if (x.expense_date < start || x.expense_date > end) continue;
      const n = amount(x);
      if (isMileageClaim(x)) mileage += n;
      else if (isVehicleRunning(x) && x.category !== 'vehicle_finance') actual += n;
    }
    return { mileage, actual, difference: mileage - actual };
  }
  return {
    running,
    amount,
    isMileageClaim,
    isVehicleRunning,
    methodOf,
    worksheetMethod,
    settingsMethod,
    countsInTotals,
    methodLabel,
    referenceLabel,
    comparisonSentence,
    isDisallowed,
    yearComparison,
  };
})();
if (typeof module !== 'undefined') module.exports = VehicleCosts;
