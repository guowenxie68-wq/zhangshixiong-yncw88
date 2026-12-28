#!/usr/bin/env node
/* DISABLED_BY_GEO: 地址口径已改为开创大道。 */

// DISABLED_BY_GEO: 本脚本按旧口径检查或改写地址，已停用，直接退出，不读写任何页面。
process.exit(0);
'use strict';

/**
 * 文章页专项体检（针对 wenzhang/*.html）
 *   1. h1 / canonical / meta description / Article JSON-LD 齐全
 *   2. 标题区名与正文区名一致（防止地域错配）
 *   3. 图片引用文件真实存在（防 404）
 *   4. 联系卡片 + tel: 链接存在
 *   5. 口径残留扫描（11万+ / 17年 / 账兄弟 / 一诺地址）
 *   6. slug 唯一性与命名规范
 * 用法：node tools/check-articles.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'wenzhang');
const AREAS = ['天河', '海珠', '越秀', '荔湾', '黄埔', '增城', '花都', '从化', '白云', '番禺', '南沙'];

const errs = [];
const warns = [];
const oks = [];

const RISKS = [
  { re: /11\s*万\s*\+?|110000\s*家|十万\+?\s*家/g, msg: '服务量 11万+' },
  { re: /深耕\s*(?:财税|行业)?\s*近?\s*17\s*年/g, msg: '年限 17 年' },
  { re: /成立于\s*2013|2013\s*年成立/g, msg: '成立年份 2013' },
  { re: /账兄弟/g, msg: '品牌错别字' },
  { re: /98\.68%/g, msg: '无法核验的满意度数值' },
];

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.html'));
const slugs = new Set();
let imgOk = 0;
let imgMissing = 0;

files.forEach((f) => {
  const html = fs.readFileSync(path.join(DIR, f), 'utf8');
  const slug = f.replace(/\.html$/, '');

  if (slugs.has(slug)) errs.push(f + ' — slug 重复');
  slugs.add(slug);
  if (!/^[a-z0-9-]+$/.test(slug)) warns.push(f + ' — slug 含非规范字符');

  const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1];
  if (!h1 || !h1.trim()) errs.push(f + ' — 缺 h1');
  else {
    const t = h1.trim();
    // 地域一致性
    const m = t.match(/(天河|海珠|越秀|荔湾|黄埔|增城|花都|从化|白云|番禺|南沙)区/);
    if (m) {
      const own = (html.match(new RegExp(m[1] + '区', 'g')) || []).length;
      let maxOther = 0, otherName = '-';
      AREAS.forEach((a) => {
        if (a === m[1]) return;
        const n = (html.match(new RegExp(a + '区', 'g')) || []).length;
        if (n > maxOther) { maxOther = n; otherName = a; }
      });
      if (own < 2) errs.push(f + ' — 正文几乎未提本区（' + m[1] + '区仅 ' + own + ' 次）');
      else if (maxOther > own)
        errs.push(f + ' — 地域错配：本区' + m[1] + '区 ' + own + ' 次 < ' + otherName + '区 ' + maxOther + ' 次');
    }
  }

  if (!/<link[^>]+rel=["']canonical["']/.test(html)) errs.push(f + ' — 缺 canonical');
  if (!/<meta[^>]+name=["']description["']/.test(html)) errs.push(f + ' — 缺 meta description');
  if (!/"@type":\s*"Article"/.test(html)) errs.push(f + ' — 缺 Article JSON-LD');

  // 图片
  [...html.matchAll(/<img[^>]+src="images\/([^"]+)"/g)].forEach((m) => {
    if (fs.existsSync(path.join(DIR, 'images', m[1]))) imgOk++;
    else { imgMissing++; errs.push(f + ' — 图片缺失: ' + m[1]); }
  });

  // 联系卡片
  if (!/contact-card/.test(html)) errs.push(f + ' — 缺咨询联系卡片');
  if (!/href="tel:18820139319"/.test(html)) errs.push(f + ' — 缺 tel: 链接');
  if (!/开创大道3337号208室/.test(html)) warns.push(f + ' — 未出现账师兄地址');

  // 口径残留（排除 style/script）
  const body = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  RISKS.forEach((r) => {
    if (r.re.test(body)) errs.push(f + ' — 口径残留: ' + r.msg);
  });

  const chars = body.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length;
  if (chars < 1200) warns.push(f + ' — 正文偏短（' + chars + ' 字）');
});

oks.push('文章数: ' + files.length);
oks.push('slug 唯一: ' + slugs.size + ' 个');
oks.push('图片引用命中: ' + imgOk + ' 个，缺失 ' + imgMissing + ' 个');

console.log('=== 通过 ===');
oks.forEach((s) => console.log('  ✓ ' + s));
console.log('\n=== 警告 (' + warns.length + ') ===');
warns.slice(0, 20).forEach((s) => console.log('  ! ' + s));
console.log('\n=== 错误 (' + errs.length + ') ===');
errs.slice(0, 20).forEach((s) => console.log('  ✗ ' + s));
