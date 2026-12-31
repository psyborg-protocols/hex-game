// summary.mjs — what a batch of games came to: node tools/summary.mjs < lines
import { readFileSync } from 'node:fs';
const g = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
const ok = g.filter(x => !x.error);
for (const e of g.filter(x => x.error)) console.log('ERROR', e.seed, e.path, e.ways, 'day', e.day, e.doing, e.error.slice(0, 260));
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const won = ok.filter(x => x.won);
console.log(`${ok.length} games, won ${won.length}, day won: median ${med(won.map(x => x.marks.won))}, from ${Math.min(...won.map(x => x.marks.won))} to ${Math.max(...won.map(x => x.marks.won))}; deaths ${(ok.reduce((n, x) => n + x.deaths, 0) / ok.length).toFixed(1)}; ${med(ok.map(x => x.ms))}ms`);
const marks = {};
for (const x of ok) for (const [k, v] of Object.entries(x.marks)) (marks[k] ||= []).push(v);
const show = process.argv[2] === 'all' ? () => true : k => !/ \d$|^bought|^trust:|^gift/.test(k) || / [25]$/.test(k);
console.log(Object.entries(marks).filter(([k]) => show(k)).map(([k, v]) => [k, med(v), v.length]).sort((a, b) => a[1] - b[1]).map(([k, m, n]) => `${k} d${m} (${n})`).join(', '));
const spent = {}; let all = 0;
for (const x of ok) for (const [k, v] of Object.entries(x.spent || {})) { spent[k] = (spent[k] || 0) + v; all += v; }
console.log('time:', Object.entries(spent).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${k} ${(v / all * 100).toFixed(0)}%`).join(', '));
for (const x of ok.filter(y => !y.won)) console.log('not won', x.seed, `day ${x.day}`, x.doing, JSON.stringify(x.skills), 'camps', x.camps, 'deaths', x.deaths, 'stalls', x.stalls, x.ways.join(), x.lastFail);
