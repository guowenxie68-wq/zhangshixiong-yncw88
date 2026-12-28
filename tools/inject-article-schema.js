#!/usr/bin/env node
'use strict';

/**
 * 文章页 GEO 增强 + sitemap 生成
 *
 * 功能：
 *   1. 为 wenzhang/*.html 注入 canonical、meta description、Article JSON-LD
 *   2. 生成站点根目录 sitemap.xml
 *
 * 幂等：已含 Article schema 的文件会被跳过，可重复执行。
 * 用法：node tools/inject-article-schema.js
 */

const fs = require('fs');
const path = require('path');

const SITE = 'https://www.yncw88.cn';
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'wenzhang');
const SITEMAP = path.join(ROOT, 'sitemap.xml');

const iso = (d) => new Date(d).toISOString().slice(0, 10);

if (!fs.existsSync(DIR)) {
  console.error('未找到目录: ' + DIR);
  process.exit(1);
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.html'));
const urls = [{ loc: SITE + '/', priority: '1.0', changefreq: 'weekly' }];

let injected = 0;
let skipped = 0;

files.forEach((file) => {
  const full = path.join(DIR, file);
  const html = fs.readFileSync(full, 'utf8');
  const url = SITE + '/wenzhang/' + encodeURI(file);

  const stat = fs.statSync(full);
  urls.push({
    loc: url,
    priority: '0.7',
    changefreq: 'monthly',
    lastmod: iso(stat.mtime),
  });

  if (html.includes('"@type": "Article"') || html.includes('"@type":"Article"')) {
    skipped++;
    return;
  }

  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/);
  let title = titleMatch ? titleMatch[1].trim() : file.replace(/\.html$/, '');
  title = title.replace(/\s*[-|]\s*账师兄\s*$/, '').trim();

  const bodyMatch = html.match(/<p[^>]*>([\s\S]*?)<\/p>/);
  let desc = '';
  if (bodyMatch) {
    desc = bodyMatch[1]
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 78);
  }
  if (!desc) desc = title.slice(0, 78);

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description: desc,
    datePublished: iso(stat.birthtime && !isNaN(stat.birthtime) ? stat.birthtime : stat.mtime),
    dateModified: iso(stat.mtime),
    author: {
      '@type': 'Organization',
      name: '账师兄（广州）企业服务有限公司',
      '@id': SITE + '/#organization',
    },
    publisher: { '@id': SITE + '/#organization' },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  };

  const block = [
    '<link rel="canonical" href="' + url + '">',
    '<meta name="description" content="' + desc.replace(/"/g, '&quot;') + '">',
    '<script type="application/ld+json">',
    JSON.stringify(schema, null, 2),
    '</script>',
  ].join('\n');

  fs.writeFileSync(full, html.replace('</head>', block + '\n</head>'), 'utf8');
  injected++;
});

let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
urls.forEach((u) => {
  xml += '  <url>\n';
  xml += '    <loc>' + u.loc + '</loc>\n';
  if (u.lastmod) xml += '    <lastmod>' + u.lastmod + '</lastmod>\n';
  xml += '    <changefreq>' + u.changefreq + '</changefreq>\n';
  xml += '    <priority>' + u.priority + '</priority>\n';
  xml += '  </url>\n';
});
xml += '</urlset>\n';
// DISABLED_BY_GEO: 本脚本只收集首页和 wenzhang/ 文章，重新生成会丢掉香港、亚马逊文章以及品牌事实页、服务页。
// sitemap.xml 已按 GEO 方案手工维护，这里不再覆盖。
console.log('sitemap.xml 未改写（DISABLED_BY_GEO）。如需更新，请手工维护 sitemap.xml。');
// fs.writeFileSync(SITEMAP, xml, 'utf8');

console.log('注入 Article schema: ' + injected + ' 篇');
console.log('已存在并跳过:       ' + skipped + ' 篇');
console.log('sitemap.xml:        ' + urls.length + ' 条 URL');
