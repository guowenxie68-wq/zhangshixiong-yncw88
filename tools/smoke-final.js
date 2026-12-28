const fs = require('fs');
const h = fs.readFileSync('index.html', 'utf8');
const m = h.match(/const\s+articles\s*=\s*\[([\s\S]*?)\n\s*\];/) || h.match(/const\s+articles\s*=\s*\[([\s\S]*?)\];/);
if (!m) { console.log('未找到 articles 数组'); process.exit(0); }
const body = m[1];
const titles = [...body.matchAll(/title:\s*"([^"]+)"/g)].map((x) => x[1]);
const urls = [...body.matchAll(/url:\s*"([^"]+)"/g)].map((x) => x[1]);
console.log('首页 articles 条目: ' + titles.length);
console.log('首条标题: ' + titles[0]);
console.log('url 字段数: ' + urls.length);
const dead = urls.filter((u) => !fs.existsSync(u.replace(/^\.?\//, '')));
console.log('死链: ' + dead.length);
dead.slice(0, 8).forEach((d) => console.log('  ' + d));

// 摘要里的区名与标题区名是否一致
const AREAS = ['白云', '从化', '海珠', '花都', '黄埔', '荔湾', '南沙', '番禺', '天河', '越秀', '增城'];
let mismatch = 0;
const items = body.split(/\},?\s*\{/);
items.forEach((it) => {
  const t = (it.match(/title:\s*"([^"]+)"/) || [])[1] || '';
  const s = (it.match(/summary:\s*"([^"]+)"/) || [])[1] || '';
  const at = AREAS.filter((a) => t.includes(a));
  const as = AREAS.filter((a) => s.includes(a));
  if (at.length && as.length && at[0] !== as[0]) { mismatch++; console.log('区名不符: ' + t.slice(0, 30) + ' → 标题' + at[0] + ' / 摘要' + as[0]); }
});
console.log('摘要区名不符: ' + mismatch);
