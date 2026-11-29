/* Shared display helpers. Canonical Brambley observations stay in their original files. */
(() => {
  const number = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const sourceNames = {brambley: 'Brambley', hqm: 'Hoquiam Bowerman Airport (HQM)', bkbw1: 'Black Knob (BKBW1)'};
  let pending;

  async function load(base) {
    if (!pending) pending = (async () => {
      try {
        const response = await fetch(base + 'data/supplemental/weather.json?v=' + Date.now(), {
          cache: 'no-store', signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error('Supplemental archive unavailable');
        const data = await response.json();
        if (data.schema_version !== 1 || !Array.isArray(data.daily) || !Array.isArray(data.solar_daily) || !Array.isArray(data.monthly_temperature)) {
          throw new Error('Unsupported supplemental archive');
        }
        return data;
      } catch (error) {
        console.warn('Nearby station supplement unavailable; showing Brambley records.', error);
        return null;
      }
    })();
    return pending;
  }

  function sourceName(source, data) {
    if (!source) return 'Unavailable';
    return data?.sources?.[source]?.label || sourceNames[source] || source;
  }

  function monthly(onsite, data) {
    const byMonth = new Map(onsite.map(row => [row.month, {...row, supplemented: false}]));
    for (const row of data?.monthly_temperature || []) {
      if (number(row.external_days) > 0) byMonth.set(row.month, {...row, supplemented: true});
    }
    return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  }

  function solar(onsite, data) {
    const byDate = new Map(onsite.map(row => [row.date, {...row, source: 'brambley'}]));
    // Null derived values deliberately suppress sensor fragments that fail coverage checks.
    for (const row of data?.solar_daily || []) byDate.set(row.date, {...row});
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  function calendar(rows) {
    if (!rows.length) return [];
    const byDate = new Map(rows.map(row => [row.date, row]));
    const dates = [...byDate.keys()].sort();
    const result = [];
    const end = dates.at(-1);
    for (const day = new Date(dates[0] + 'T12:00:00Z'); day.toISOString().slice(0, 10) <= end; day.setUTCDate(day.getUTCDate() + 1)) {
      const date = day.toISOString().slice(0, 10);
      result.push(byDate.get(date) || {date, kwh_m2: null, complete: false, source: null});
    }
    return result;
  }

  window.BrambleySupplements = {load, sourceName, monthly, solar, calendar, number};
})();
