(async () => {
  const RAW = 'https://raw.githubusercontent.com/TrentinP/brambley-weather/main/';
  const $ = id => document.getElementById(id);
  const num = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const fmt = (value, digits = 1, unit = '') => value == null ? '—' : Number(value).toFixed(digits) + unit;
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const supplement = window.BrambleySupplements || {load: async () => null, sourceName: source => source === 'brambley' ? 'Brambley' : 'Unavailable'};
  const supplementalPromise = supplement.load(RAW);
  let rows = [], supplemental = null, generation = 0;

  async function text(path) {
    const response = await fetch(RAW + path + '?v=' + Date.now());
    if (!response.ok) throw Error(path);
    return response.text();
  }
  function csv(input) {
    const lines = input.trim().split(/\r?\n/), headers = lines[0].split(',');
    return lines.slice(1).filter(Boolean).map(line => {
      const values = line.split(',');
      return Object.fromEntries(headers.map((key, index) => [key, values[index] ?? '']));
    });
  }
  function normalize(row) {
    return {
      date: row.date || row.date_local,
      avg: num(row.avg_c ?? row.temperature_avg_c), high: num(row.high_c ?? row.temperature_high_c), low: num(row.low_c ?? row.temperature_low_c),
      rain: num(row.rain_mm ?? row.rain_total_mm), gust: num(row.gust_kn ?? row.peak_gust_kn),
      pressure: num(row.pressure_hpa ?? row.pressure_avg_hpa), humidity: num(row.humidity_pct ?? row.humidity_avg_pct),
      uv: num(row.uv_max), solarAvg: num(row.solar_avg_w_m2), solarPeak: num(row.solar_max_w_m2 ?? row.solar_peak_w_m2),
      solarEnergy: num(row.solar_energy_kwh_m2), windAvg: num(row.wind_avg_kn), observations: num(row.observation_count),
      temperatureSources: {avg_c: 'brambley', high_c: 'brambley', low_c: 'brambley'},
      solarSource: 'brambley', solarCoverage: null, temperatureCoverage: null, solarStatus: 'Original station record',
    };
  }
  function applySupplement(original, derived) {
    const result = {...(original || normalize(derived))};
    result.temperatureSources = {...result.temperatureSources};
    for (const [key, field] of [['avg', 'avg_c'], ['high', 'high_c'], ['low', 'low_c']]) {
      if (!original || result[key] == null) {
        result[key] = num(derived[field]);
        result.temperatureSources[field] = result[key] == null ? null : (derived.temperature_sources?.[field] || derived.temperature_source);
      }
    }
    result.solarAvg = num(derived.solar_avg_w_m2);
    result.solarPeak = num(derived.solar_max_w_m2);
    result.solarEnergy = num(derived.solar_energy_kwh_m2);
    result.solarSource = derived.solar_source;
    result.temperatureCoverage = derived.temperature_coverage;
    result.solarCoverage = derived.solar_coverage;
    result.solarStatus = result.solarEnergy == null ? 'Insufficient valid coverage' : 'Daily coverage accepted';
    return result;
  }
  function prettyDate(date) {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-US', {year: 'numeric', month: 'short', day: 'numeric'});
  }
  const sourceName = source => supplement.sourceName(source, supplemental);
  const external = source => Boolean(source && source !== 'brambley');
  function detail(row) {
    const peakLabel = row.solarSource === 'bkbw1' ? 'Peak hourly mean irradiance' : 'Solar peak';
    const cells = [
      ['Mean temperature', fmt(row.avg, 1, ' °C')],
      ['Temperature mean source', row.avg == null ? 'Unavailable' : sourceName(row.temperatureSources.avg_c)],
      ['Temperature high source', row.high == null ? 'Unavailable' : sourceName(row.temperatureSources.high_c)],
      ['Temperature low source', row.low == null ? 'Unavailable' : sourceName(row.temperatureSources.low_c)],
      ['Mean humidity', fmt(row.humidity, 0, '%')], ['Mean pressure', fmt(row.pressure, 1, ' hPa')],
      ['Mean wind', fmt(row.windAvg, 1, ' kn')], ['UV maximum', fmt(row.uv, 0)],
      ['Solar average', fmt(row.solarAvg, 1, ' W/m²')], [peakLabel, fmt(row.solarPeak, 1, ' W/m²')],
      ['Solar energy', fmt(row.solarEnergy, 2, ' kWh/m²')],
      ['Solar source', row.solarEnergy == null ? 'Unavailable' : sourceName(row.solarSource)],
      ['Solar status', row.solarStatus],
      ['Brambley observation count', row.observations == null ? '—' : String(row.observations)],
    ];
    if (row.solarCoverage) cells.push(['Solar coverage', fmt(num(row.solarCoverage.covered_hours), 2) + ' / ' + fmt(num(row.solarCoverage.expected_hours), 0) + ' hours']);
    return '<div class="bwa-detailgrid">' + cells.map(([label, value]) => '<div><small>' + escape(label) + '</small><b>' + escape(value) + '</b></div>').join('') + '</div>';
  }
  function filtered() {
    const month = $('bwa-month').value;
    return rows.filter(row => month === 'all' || row.date.slice(5, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
  }
  function render() {
    const selected = filtered();
    $('bwa-count').textContent = selected.length + ' daily record' + (selected.length === 1 ? '' : 's');
    $('bwa-body').innerHTML = selected.map((row, index) => {
      const borrowed = Object.values(row.temperatureSources).some(external) || external(row.solarSource);
      const mark = field => external(row.temperatureSources[field]) ? ' †' : '';
      return '<tr class="bwa-main" data-i="' + index + '"><td>' + prettyDate(row.date) + (borrowed ? '<br><small class="bwa-source">Includes regional data</small>' : '') + '</td><td>' + fmt(row.high, 1, ' °C') + mark('high_c') + '</td><td>' + fmt(row.low, 1, ' °C') + mark('low_c') + '</td><td>' + fmt(row.rain, 1, ' mm') + '</td><td>' + fmt(row.gust, 1, ' kn') + '</td><td><span class="bwa-arrow">›</span></td></tr><tr class="bwa-detail" data-detail="' + index + '" hidden><td colspan="6">' + detail(row) + '</td></tr>';
    }).join('');
    $('bwa-body').querySelectorAll('.bwa-main').forEach(row => row.addEventListener('click', () => {
      const details = $('bwa-body').querySelector('[data-detail="' + row.dataset.i + '"]');
      const open = !details.hidden;
      details.hidden = open;
      row.classList.toggle('open', !open);
    }));
  }
  async function load() {
    const request = ++generation, year = $('bwa-year').value;
    $('bwa-body').innerHTML = '<tr><td colspan="6" class="bwa-nodata">Loading ' + year + '…</td></tr>';
    $('bwa-message').hidden = true;
    try {
      let history = csv(await text('data/historical/daily/' + year + '.csv')).map(normalize);
      if (year === String(new Date().getFullYear())) {
        try {
          const current = JSON.parse(await text('data/current.json')), month = (current.observed_at_local || '').slice(0, 7);
          if (month.startsWith(year + '-')) {
            const live = csv(await text('data/daily/' + month + '.csv')).map(normalize), byDate = new Map(history.map(row => [row.date, row]));
            live.forEach(row => byDate.set(row.date, row));
            history = [...byDate.values()];
          }
        } catch (error) { console.warn('Current daily archive unavailable.', error); }
      }
      supplemental = await supplementalPromise;
      const byDate = new Map(history.map(row => [row.date, row]));
      for (const derived of supplemental?.daily || []) {
        if (derived.date.startsWith(year + '-')) byDate.set(derived.date, applySupplement(byDate.get(derived.date), derived));
      }
      if (request !== generation) return;
      rows = [...byDate.values()];
      $('bwa-supplement-note').textContent = supplemental
        ? '† Airport temperature. Marked rows contain nearby station measurements; expand a row for the source of each field. Supplements are available through ' + prettyDate(supplemental.as_of_date) + '. CSV downloads include source and coverage columns.'
        : 'The regional supplement is unavailable. Showing original Brambley records; missing station values remain blank.';
      render();
    } catch (error) {
      if (request !== generation) return;
      rows = [];
      $('bwa-body').innerHTML = '';
      $('bwa-count').textContent = '0 records';
      $('bwa-message').textContent = 'The selected year could not be loaded from the weather archive.';
      $('bwa-message').hidden = false;
    }
  }
  function download() {
    const out = [['date','high_c','low_c','rain_mm','peak_gust_kn','mean_c','humidity_pct','pressure_hpa','uv_max','solar_avg_w_m2','solar_peak_w_m2','solar_energy_kwh_m2','temperature_high_source','temperature_low_source','temperature_mean_source','solar_source','solar_peak_method','solar_coverage_hours','solar_expected_hours','solar_status','temperature_coverage_hours','temperature_expected_hours']];
    filtered().reverse().forEach(row => out.push([
      row.date,row.high,row.low,row.rain,row.gust,row.avg,row.humidity,row.pressure,row.uv,row.solarAvg,row.solarPeak,row.solarEnergy,
      row.high == null ? '' : sourceName(row.temperatureSources.high_c),row.low == null ? '' : sourceName(row.temperatureSources.low_c),row.avg == null ? '' : sourceName(row.temperatureSources.avg_c),
      row.solarEnergy == null ? '' : sourceName(row.solarSource),row.solarPeak == null ? '' : row.solarSource === 'bkbw1' ? 'maximum hourly mean' : 'station sampled peak',
      row.solarCoverage?.covered_hours,row.solarCoverage?.expected_hours,row.solarStatus,
      row.temperatureCoverage?.covered_hours,row.temperatureCoverage?.expected_hours,
    ]));
    const cell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const blob = new Blob([out.map(row => row.map(cell).join(',')).join('\n')], {type:'text/csv'}), link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'brambley-weather-' + $('bwa-year').value + ($('bwa-month').value === 'all' ? '' : '-' + $('bwa-month').value) + '.csv';
    document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(link.href);
  }
  $('bwa-year').addEventListener('change', load);
  $('bwa-month').addEventListener('change', render);
  $('bwa-download').addEventListener('click', download);
  await load();
})();
