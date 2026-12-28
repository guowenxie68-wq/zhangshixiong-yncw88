#!/usr/bin/env node
'use strict';

/**
 * DOM / 无障碍 / 响应式 静态自检（无需浏览器）
 *   1. id 唯一性
 *   2. aria-controls / aria-labelledby 指向的 id 必须存在
 *   3. 每个 .faq-trigger 必须有 aria-expanded 与 aria-controls；每个 .faq-panel 必须有 role=region 与 aria-labelledby
 *   4. 导航锚点（#xxx）必须有对应元素
 *   5. 移动端菜单按钮 aria-controls 指向存在
 *   6. 响应式断点类覆盖检查
 *   7. 图片 loading/decoding 属性覆盖
 * 用法：node tools/dom-check.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const errs = [];
const warns = [];
const oks = [];

function check(rel) {
  const full = path.join(ROOT, rel);
  const html = fs.readFileSync(full, 'utf8');
  const tag = rel + ': ';

  // 去掉 script 与 style，避免 JS/CSS 里的字符串干扰
  const dom = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // 1. id 唯一性
  const ids = [...dom.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  if (dup.length) errs.push(tag + 'id 重复: ' + [...new Set(dup)].join(', '));
  else oks.push(tag + 'id 唯一（' + ids.length + ' 个）');
  const idSet = new Set(ids);

  // 2. aria-controls / aria-labelledby 引用完整性
  let refOk = 0;
  [...dom.matchAll(/aria-controls=["']([^"']+)["']/g)].forEach((m) => {
    m[1].split(/\s+/).forEach((ref) => {
      if (!idSet.has(ref)) errs.push(tag + 'aria-controls="' + ref + '" 无对应元素');
      else refOk++;
    });
  });
  [...dom.matchAll(/aria-labelledby=["']([^"']+)["']/g)].forEach((m) => {
    m[1].split(/\s+/).forEach((ref) => {
      if (!idSet.has(ref)) errs.push(tag + 'aria-labelledby="' + ref + '" 无对应元素');
      else refOk++;
    });
  });
  oks.push(tag + 'ARIA 引用完整（' + refOk + ' 处）');

  // 3. FAQ 手风琴 ARIA 完整性
  const triggers = [...dom.matchAll(/<button[^>]*class="[^"]*faq-trigger[^"]*"[^>]*>/g)].map(
    (m) => m[0]
  );
  const panels = [...dom.matchAll(/<div[^>]*class="[^"]*faq-panel[^"]*"[^>]*>/g)].map((m) => m[0]);
  if (triggers.length) {
    triggers.forEach((t, i) => {
      if (!/aria-expanded=/.test(t)) errs.push(tag + 'faq-trigger #' + (i + 1) + ' 缺 aria-expanded');
      if (!/aria-controls=/.test(t)) errs.push(tag + 'faq-trigger #' + (i + 1) + ' 缺 aria-controls');
      if (!/\sid=/.test(t)) warns.push(tag + 'faq-trigger #' + (i + 1) + ' 缺 id（aria-labelledby 需引用）');
    });
    panels.forEach((p, i) => {
      if (!/role=["']region["']/.test(p)) errs.push(tag + 'faq-panel #' + (i + 1) + ' 缺 role="region"');
      if (!/aria-labelledby=/.test(p))
        errs.push(tag + 'faq-panel #' + (i + 1) + ' 缺 aria-labelledby');
    });
    if (triggers.length === panels.length)
      oks.push(tag + 'FAQ 手风琴 ARIA 完整（' + triggers.length + ' 组）');
    else errs.push(tag + 'trigger ' + triggers.length + ' vs panel ' + panels.length + ' 数量不匹配');
  }

  // 4. 站内锚点
  const anchors = [...new Set([...dom.matchAll(/href=["']#([^"']+)["']/g)].map((m) => m[1]))];
  const dead = anchors.filter((a) => a && a !== '#' && !idSet.has(a));
  if (dead.length) errs.push(tag + '锚点无目标: ' + dead.join(', '));
  else oks.push(tag + '站内锚点全部有效（' + anchors.length + ' 个: ' + anchors.join(' ') + '）');

  // 5. 移动端菜单按钮
  const menuBtn = dom.match(/<button[^>]*aria-controls=["']([^"']*menu[^"']*)["'][^>]*>/i);
  if (menuBtn) oks.push(tag + '移动端菜单按钮已绑定 ' + menuBtn[1]);
  else warns.push(tag + '未找到带 aria-controls 的菜单按钮');

  // 6. 响应式断点
  const bps = ['sm:', 'md:', 'lg:', 'xl:'];
  const used = bps.filter((b) => dom.includes(b));
  if (used.length >= 3) oks.push(tag + '响应式断点: ' + used.join(' '));
  else warns.push(tag + '响应式断点覆盖偏少: ' + (used.join(' ') || '无'));
  if (!/name=["']viewport["']/.test(dom)) errs.push(tag + '缺 viewport meta');
  else oks.push(tag + 'viewport meta 存在');

  // 7. 图片属性
  const imgs = [...dom.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  const noLazy = imgs.filter((i) => !/loading=["']lazy["']/.test(i));
  const noAlt = imgs.filter((i) => !/alt=/.test(i));
  oks.push(
    tag + '图片 ' + imgs.length + ' 张，未懒加载 ' + noLazy.length + ' 张（hero 优先加载属正常）'
  );
  if (noAlt.length) warns.push(tag + '缺 alt 的图片 ' + noAlt.length + ' 张');

  return { triggers: triggers.length, imgs: imgs.length };
}

console.log('=== 首页 ===');
const r = check('index.html');

console.log('\n=== 通过 ===');
oks.forEach((s) => console.log('  ✓ ' + s));
console.log('\n=== 警告 (' + warns.length + ') ===');
warns.forEach((s) => console.log('  ! ' + s));
console.log('\n=== 错误 (' + errs.length + ') ===');
errs.forEach((s) => console.log('  ✗ ' + s));

// 文章页抽样
console.log('\n=== 文章页抽样 ===');
const dir = path.join(ROOT, 'wenzhang');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
let sampleErr = 0;
[files[0], files[Math.floor(files.length / 2)], files[files.length - 1]].forEach((f) => {
  const html = fs.readFileSync(path.join(dir, f), 'utf8');
  if (!/viewport/.test(html)) {
    console.log('  ✗ ' + f + ' 缺 viewport');
    sampleErr++;
  }
  if (!/<script[^>]+application\/ld\+json/.test(html)) {
    console.log('  ✗ ' + f + ' 缺 JSON-LD');
    sampleErr++;
  }
});
console.log(
  '  抽样 3 篇，' + (sampleErr ? sampleErr + ' 处问题' : 'viewport 与 JSON-LD 均正常')
);
