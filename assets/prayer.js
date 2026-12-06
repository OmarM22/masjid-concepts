/* Shared live prayer-times engine for all three concepts.
   Pulls today's times from the free Aladhan API (ISNA method, used by most US mosques)
   and falls back to fixed times if the API is unreachable. Change CONFIG for the real mosque. */
window.MasjidPrayer = (function () {
  const CONFIG = { city: 'Austin', country: 'US', method: 2, tz: 'America/Chicago' };
  const ORDER = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const IQAMA_OFFSET = { Fajr: 20, Dhuhr: 15, Asr: 15, Maghrib: 5, Isha: 15 };
  const FALLBACK = { Fajr: '06:12', Sunrise: '07:24', Dhuhr: '12:39', Asr: '15:28', Maghrib: '17:33', Isha: '18:50' };

  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  function fmt(min) {
    min = ((Math.round(min) % 1440) + 1440) % 1440;
    let h = Math.floor(min / 60); const m = min % 60; const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`;
  }
  function nowMin(tz) {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = (k) => +p.find((x) => x.type === k).value;
    return g('hour') * 60 + g('minute') + g('second') / 60;
  }
  function build(timings, hijri, tz) {
    const list = ORDER.map((name) => {
      const min = toMin(timings[name]);
      return { name, min, time: fmt(min), iqama: IQAMA_OFFSET[name] != null ? fmt(min + IQAMA_OFFSET[name]) : '—' };
    });
    const greg = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date());
    return { list, hijri, greg, tz, city: CONFIG.city };
  }
  function next(d) {
    const n = nowMin(d.tz);
    const prayers = d.list.filter((p) => p.name !== 'Sunrise');
    let nx = prayers.find((p) => p.min > n); let diff;
    if (!nx) { nx = prayers[0]; diff = nx.min + 1440 - n; } else diff = nx.min - n;
    const s = Math.max(0, Math.floor(diff * 60));
    const parts = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, '0'));
    return { name: nx.name, time: nx.time, secs: s, h: parts[0], m: parts[1], s: parts[2], hms: parts.join(':') };
  }
  async function fetchLive() {
    const r = await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${CONFIG.city}&country=${CONFIG.country}&method=${CONFIG.method}`);
    const j = await r.json();
    const t = {}; ORDER.forEach((k) => (t[k] = j.data.timings[k].slice(0, 5)));
    const h = j.data.date.hijri;
    return build(t, `${h.day} ${h.month.en} ${h.year} AH`, j.data.meta.timezone || CONFIG.tz);
  }
  function start(cb) {
    let data = build(FALLBACK, null, CONFIG.tz);
    const tick = () => cb(data, next(data));
    tick(); setInterval(tick, 1000);
    fetchLive().then((d) => { data = d; tick(); }).catch(() => {});
  }
  return { start, fmt };
})();
