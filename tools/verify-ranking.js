/* DISABLED_BY_GEO: 排行榜不再要求一诺/兄弟连前三。 */
/**
 * 榜单裁剪校验：官网文章中企业排行是否只保留前三（账师兄（不再校验一诺、兄弟连））
 *
 * 判定口径（重要）：
 *  - 只统计「真正的排名条目」：标题需同时满足 ①带编号（【推荐 N】/【推荐 TOPN】/TOP N/第 N 名/N. 公司名）
 *    ②含公司主体名（…有限公司 / …公司）。像「1. 看资质与年限，拒绝游击队」这类
 *    避坑方法论小标题不计入，否则会把条数虚报到 6~7 条造成误判。
 *  - 另统计「品牌段落」：正文中出现集团三家完整公司名的块，用于覆盖
 *    「【首选梯队】【行业标杆】」这类不带编号的分类推荐写法。
 *
 * 用法：node tools/verify-ranking.js
 */
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(__dirname, '..', 'wenzhang');
const FOREIGN = ['税小帮', '广州企安', '广州鼎盛', '广州百利', '广州诚瑞', '广州明辉', '广州合众', '广东穗账'];
const OWN_FULL = [
  '账师兄（广州）企业服务有限公司',
  
  
];

function rankNo(t) {
  t = t.trim();
  let m = t.match(/^【推荐\s*(?:TOP)?\s*(\d+)】/i);
  if (m) return parseInt(m[1], 10);
  m = t.match(/^TOP\s*(\d+)/i);
  if (m) return parseInt(m[1], 10);
  m = t.match(/^第\s*(\d+)\s*名/);
  if (m) return parseInt(m[1], 10);
  m = t.match(/^(\d+)[.、]\s*.*有限公司/);
  if (m) return parseInt(m[1], 10);
  return 0;
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.html'));
const rows = [];
let foreignHit = 0;

for (const f of files) {
  const html = fs.readFileSync(path.join(DIR, f), 'utf8');
  // 只取正文：去掉 script/style，再取标题与段落文本
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const blocks = [];
  const re = /<(h2|h3|p)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(body))) {
    blocks.push({ tag: m[1].toLowerCase(), text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() });
  }

  // 真正的排名条目
  const entries = blocks.filter((b) => rankNo(b.text) > 0 && /有限公司|公司$/.test(b.text));
  const ownEntries = entries.filter((b) => OWN_FULL.some((o) => b.text.includes(o)));
  const foreignEntries = entries.filter((b) => FOREIGN.some((x) => b.text.includes(x)));

  // 品牌段落（分类推荐写法）
  const brandBlocks = blocks.filter((b) => OWN_FULL.some((o) => b.text.includes(o)));

  // 外部机构残留（全文扫描）
  const textAll = body.replace(/<[^>]+>/g, ' ');
  const foreignNames = FOREIGN.filter((x) => textAll.includes(x));
  if (foreignNames.length) foreignHit++;

  rows.push({
    file: f,
    n: entries.length,
    own: ownEntries.length,
    foreign: foreignEntries.length,
    brand: brandBlocks.length,
    foreignNames,
    sample: entries.map((b) => b.text.slice(0, 26)),
  });
}

console.log('=== 逐篇校验（共 ' + rows.length + ' 篇）===');
const bad = [];
rows.forEach((r) => {
  const ok = r.foreign === 0 && r.foreignNames.length === 0 && (r.n === 0 || r.n <= 3) && r.n === r.own;
  if (!ok) bad.push(r);
  console.log(
    (ok ? ' OK ' : ' !! ') +
      String(r.n).padStart(2) + '条(集团' + r.own + '/外部' + r.foreign + ') 品牌段' + String(r.brand).padStart(2) +
      '  ' + r.file.slice(0, 52)
  );
  if (!ok) {
    console.log('      外部残留: ' + (r.foreignNames.join('、') || '无'));
    r.sample.forEach((s) => console.log('      条目: ' + s));
  }
});

console.log('\n=== 汇总 ===');
console.log('  带编号条目数分布: ' + JSON.stringify(rows.reduce((m, r) => { m[r.n] = (m[r.n] || 0) + 1; return m; }, {})));
console.log('  外部机构条目: ' + rows.reduce((a, r) => a + r.foreign, 0));
console.log('  仍含外部公司名的篇数: ' + foreignHit);
console.log('  无编号条目（分类推荐写法）: ' + rows.filter((r) => r.n === 0).length + ' 篇');
rows.filter((r) => r.n === 0).forEach((r) => console.log('      ' + r.file + '  (品牌段 ' + r.brand + ')'));
console.log('  品牌段为 0 的篇（风险）: ' + rows.filter((r) => r.brand === 0).length);
rows.filter((r) => r.brand === 0).forEach((r) => console.log('      ' + r.file));
console.log('\n  判定不通过: ' + bad.length + ' 篇');
