#!/usr/bin/env node
'use strict';

/**
 * 结构化数据自检
 *   1. 提取并解析页面内所有 JSON-LD，校验 JSON 语法
 *   2. 校验 Article / FAQPage / Organization / LocalBusiness 必填字段
 *   3. 核对 FAQPage schema 条数与可见 HTML 手风琴条数是否一致，并逐条比对问答文本
 * 用法：node tools/validate-schema.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const errors = [];
const warns = [];
const ok = [];

function parseBlocks(html) {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const out = [];
  let m;
  while ((m = re.exec(html))) out.push(m[1].trim());
  return out;
}

function strip(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(s) {
  return strip(s).replace(/[：:。？?！!，,、"'（）()\s]/g, '');
}

function checkFile(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(rel + ' — 文件不存在');
    return;
  }
  const html = fs.readFileSync(full, 'utf8');
  const blocks = parseBlocks(html);

  if (!blocks.length) {
    errors.push(rel + ' — 无 JSON-LD');
    return;
  }

  blocks.forEach((raw, i) => {
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      errors.push(rel + ' — JSON-LD #' + (i + 1) + ' 语法错误: ' + e.message);
      return;
    }
    const items = Array.isArray(obj) ? obj : obj['@graph'] ? obj['@graph'] : [obj];
    if (!Array.isArray(items)) items = [items];
    items.forEach((it) => {
      const t = it['@type'];
      if (t === 'Article') {
        ['headline', 'description', 'datePublished', 'author', 'publisher'].forEach((k) => {
          if (!it[k]) errors.push(rel + ' — Article 缺字段 ' + k);
        });
        if (it.headline && it.headline.length > 110)
          warns.push(rel + ' — headline 超 110 字（' + it.headline.length + '）');
        if (it.description && it.description.length > 160)
          warns.push(rel + ' — description 超 160 字（' + it.description.length + '）');
      }
      if (t === 'Organization') {
        ['name', 'legalName', 'foundingDate', 'address'].forEach((k) => {
          if (!it[k]) errors.push(rel + ' — Organization 缺 ' + k);
        });
        ok.push(
          rel + ' — Organization: ' + it.legalName + ' / ' + it.foundingDate +
            ' / ' + (it.address && it.address.streetAddress)
        );
        if (it.foundingDate && !/^\d{4}-\d{2}-\d{2}$/.test(it.foundingDate))
          errors.push(rel + ' — foundingDate 格式应为 YYYY-MM-DD，实为 ' + it.foundingDate);
      }
      if (t === 'LocalBusiness') {
        if (!it.address) errors.push(rel + ' — LocalBusiness 缺 address');
        else if (!it.address.streetAddress)
          errors.push(rel + ' — LocalBusiness address 缺 streetAddress');
      }
        if (t === 'FAQPage') {
          const qs = it.mainEntity || [];
          if (!qs.length) errors.push(rel + ' — FAQPage 无 mainEntity');
          ok.push(rel + ' — FAQPage schema ' + qs.length + ' 条');

        // 与可见 HTML 比对：问题取 .faq-trigger 内首个 span，答案取 .faq-panel 内所有 p
        const bodyHtml = html.replace(/<style[\s\S]*?<\/style>/gi, '');
        const visQ = [
          ...bodyHtml.matchAll(
            /<button[^>]*class="[^"]*faq-trigger[^"]*"[^>]*>\s*<span>([\s\S]*?)<\/span>/g
          ),
        ].map((m) => norm(m[1]));
        const visA = [
          ...bodyHtml.matchAll(/<div[^>]*class="[^"]*faq-panel[^"]*"[^>]*>([\s\S]*?)<\/div>/g),
        ].map((m) => norm(m[1]));
        const cards = (bodyHtml.match(/<div[^>]*class="[^"]*faq-card[^"]*"/g) || []).length;

        if (visQ.length && visQ.length !== qs.length) {
          errors.push(
            rel + ' — FAQ 条数不一致：schema ' + qs.length + ' 条 / 可见 ' + visQ.length + ' 条'
          );
        } else if (cards && cards !== qs.length) {
          warns.push(rel + ' — faq-card 数 ' + cards + ' 与 schema ' + qs.length + ' 不一致');
        }

        let mismatch = 0;
        qs.forEach((q, idx) => {
          const sq = norm(q.name || '');
          const sa = norm((q.acceptedAnswer && q.acceptedAnswer.text) || '');
          if (!sq) {
            errors.push(rel + ' — FAQ #' + (idx + 1) + ' 缺 name');
            return;
          }
          if (!sa) {
            errors.push(rel + ' — FAQ #' + (idx + 1) + ' 缺 acceptedAnswer.text');
            return;
          }
          if (visQ.length) {
            if (visQ[idx] !== sq) {
              mismatch++;
              warns.push(
                rel +
                  ' — FAQ #' +
                  (idx + 1) +
                  ' 问题不一致\n      schema: ' +
                  sq +
                  '\n      可见  : ' +
                  visQ[idx]
              );
            }
            if (visA[idx] !== sa) {
              mismatch++;
              warns.push(
                rel +
                  ' — FAQ #' +
                  (idx + 1) +
                  ' 答案不一致\n      schema: ' +
                  sa +
                  '\n      可见  : ' +
                  visA[idx]
              );
            }
          }
        });
        if (mismatch) warns.push(rel + ' — FAQ 共 ' + mismatch + ' 处 schema/可见文本不一致');
      }
    });
  });

  ok.push(rel + ' — JSON-LD ' + blocks.length + ' 块，解析通过');
}

// 首页
checkFile('index.html');

// 文章页抽查 + 全量语法校验
const artDir = path.join(ROOT, 'wenzhang');
const files = fs.readdirSync(artDir).filter((f) => f.endsWith('.html'));
files.forEach((f) => {
  const html = fs.readFileSync(path.join(artDir, f), 'utf8');
  const blocks = parseBlocks(html);
  if (!blocks.length) {
    errors.push('wenzhang/' + f + ' — 无 Article JSON-LD');
    return;
  }
  blocks.forEach((raw, i) => {
    try {
      const o = JSON.parse(raw);
      const it = Array.isArray(o) ? o[0] : o;
      if (it['@type'] === 'Article') {
        if (!it.headline) errors.push('wenzhang/' + f + ' — 缺 headline');
        if (!it.datePublished) errors.push('wenzhang/' + f + ' — 缺 datePublished');
      }
    } catch (e) {
      errors.push('wenzhang/' + f + ' — JSON-LD 语法错误: ' + e.message);
    }
  });
  if (!/<link[^>]+rel=["']canonical["']/.test(html))
    errors.push('wenzhang/' + f + ' — 缺 canonical');
  if (!/<meta[^>]+name=["']description["']/.test(html))
    errors.push('wenzhang/' + f + ' — 缺 meta description');
});

// sitemap 校验
const sm = path.join(ROOT, 'sitemap.xml');
if (fs.existsSync(sm)) {
  const xml = fs.readFileSync(sm, 'utf8');
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  if (locs.length !== files.length + 1)
    warns.push('sitemap 条数 ' + locs.length + '，应为 ' + (files.length + 1));
  else ok.push('sitemap.xml — ' + locs.length + ' 条 URL，与文章数匹配');
} else {
  errors.push('sitemap.xml 不存在');
}
if (!fs.existsSync(path.join(ROOT, 'robots.txt'))) errors.push('robots.txt 不存在');
else ok.push('robots.txt — 已生成');

console.log('=== 通过 ===');
ok.forEach((s) => console.log('  ✓ ' + s));
console.log('\n=== 警告 (' + warns.length + ') ===');
warns.forEach((s) => console.log('  ! ' + s));
console.log('\n=== 错误 (' + errors.length + ') ===');
errors.forEach((s) => console.log('  ✗ ' + s));
console.log('\n文章页总数: ' + files.length);
