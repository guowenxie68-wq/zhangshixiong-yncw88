#!/usr/bin/env node
'use strict';

/**
 * 用 wenzhang/、xianggang/、yamaxun/ 三个目录下的文章重建 index.html 中的文章数据
 * （首页「专业文章」板块由三个独立数组 + 独立分页渲染，文章替换后必须同步，否则全是死链）
 *
 * 目录与业务线对应：
 *   wenzhang/   内地财税文章  -> neidiArticles 数组 + #article-list 静态卡片（爬虫友好）
 *   xianggang/  香港业务文章  -> hkArticles 数组 + #hk-article-list 静态卡片（爬虫友好）
 *   yamaxun/    亚马逊业务文章 -> amazonArticles 数组 + #amazon-article-list 静态卡片（爬虫友好）
 *
 * 关键点：三个专区的文章卡片都「静态 HTML 直出」，即使 AI 爬虫不执行 JS 也能读到
 *         每篇文章的 URL 与标题；JS 分页在页面加载后接管容器，渲染分页视图。
 *
 * 排序规则：按文章页标注的发布日期倒序（同日按 slug 稳定排序），
 *          新发布的文章自然排在最前。
 *
 * 幂等：可重复执行。
 * 用法：node tools/sync-index-articles.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');

// 业务线目录
const DIRS = ['wenzhang', 'xianggang', 'yamaxun'];

// 收集各目录文章
const collect = (dir) => {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full)
    .filter((f) => f.endsWith('.html'))
    .map((f) => {
      const html = fs.readFileSync(path.join(full, f), 'utf8');
      let title = ((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim();
      title = title.replace(/\s*[-|]\s*账师兄\s*$/, '').trim();
      const desc = ((html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/) || [])[1] || '').trim();
      const date = ((html.match(/fa-calendar-o[^>]*><\/i>(\d{4}-\d{2}-\d{2})/) || [])[1] || '').trim();
      return { title, summary: desc || title, url: dir + '/' + f, date, slug: f.replace(/\.html$/, ''), dir };
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
};

const neidiItems = collect('wenzhang');
const hkItems = collect('xianggang');
const amazonItems = collect('yamaxun');

const total = neidiItems.length + hkItems.length + amazonItems.length;
if (total === 0) {
  console.error('未在任何业务线目录下找到文章');
  process.exit(1);
}

// ---------- 生成三个 JS 数组声明 ----------
const arrEntry = (it) =>
  '            {\n' +
  '                title: ' + JSON.stringify(it.title) + ',\n' +
  '                summary: ' + JSON.stringify(it.summary) + ',\n' +
  '                url: ' + JSON.stringify(it.url) + '\n' +
  '            }';

const makeArray = (name, items) => {
  if (!items.length) return '        const ' + name + ' = [];';
  return '        const ' + name + ' = [\n' + items.map(arrEntry).join(',\n') + '\n        ];';
};

const arraysBlock =
  makeArray('neidiArticles', neidiItems) + '\n\n' +
  makeArray('hkArticles', hkItems) + '\n\n' +
  makeArray('amazonArticles', amazonItems);

// ---------- 替换 index.html 中的三个数组 ----------
let html = fs.readFileSync(INDEX, 'utf8');

// 用注释锚点定位数组声明段（不依赖数组是否为空 / 是否多行，保证幂等）
const ARR_START = '// SYNC-ARRAYS-START';
const ARR_END = '// SYNC-ARRAYS-END';
const arrS = html.indexOf(ARR_START);
const arrE = html.indexOf(ARR_END);
if (arrS < 0 || arrE < 0 || arrE < arrS) {
  console.error('未定位到 SYNC-ARRAYS-START / SYNC-ARRAYS-END 锚点');
  process.exit(1);
}

html = html.slice(0, arrS + ARR_START.length) + '\n\n' + arraysBlock + '\n        ' + html.slice(arrE);
console.log('已重建三个数组：内地 ' + neidiItems.length + ' / 香港 ' + hkItems.length + ' / 亚马逊 ' + amazonItems.length);

// ---------- 同步 #article-list 静态卡片（仅内地文章，爬虫友好） ----------
const cardHtml = (it, i) =>
  '                <div class="article-item bg-white rounded-xl p-6 shadow-sm border border-gray-100" data-idx="' + i + '">\n' +
  '                    <div class="flex items-start justify-between gap-4">\n' +
  '                        <div class="flex-1 min-w-0">\n' +
  '                            <h3 class="text-lg font-bold article-title mb-2">\n' +
  '                                <a href="' + it.url + '" class="hover:underline">' + it.title + '</a>\n' +
  '                            </h3>\n' +
  '                            <p class="text-gray-500 text-sm leading-relaxed line-clamp-2">' + it.summary + '</p>\n' +
  '                        </div>\n' +
  '                        <a href="' + it.url + '" class="flex-shrink-0 mt-1 text-primary hover:text-primary/80 text-sm font-medium whitespace-nowrap">\n' +
  '                            阅读全文 <i class="fa fa-angle-right ml-1" aria-hidden="true"></i>\n' +
  '                        </a>\n' +
  '                    </div>\n' +
  '                </div>';

// 用注释锚点定位 #article-list 内卡片区域，替换中间内容（不破坏 #article-list / #pagination 结构）
function syncCards(startAnchor, endAnchor, items, label) {
  const startIdx = html.indexOf(startAnchor);
  const endIdx = html.indexOf(endAnchor);
  if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
    console.error('未定位到 ' + startAnchor + ' / ' + endAnchor + ' 锚点，跳过「' + label + '」卡片同步');
    return;
  }
  const start = startIdx + startAnchor.length;
  const replacement = items.length
    ? '\n' + items.map(cardHtml).join('\n') + '\n                '
    : '\n                    <!-- （当前暂无文章） -->\n                ';
  html = html.slice(0, start) + replacement + html.slice(endIdx);
  console.log('已同步「' + label + '」静态卡片：' + items.length + ' 张');
}

syncCards('<!-- SYNC-ARTICLE-CARDS-START -->', '<!-- SYNC-ARTICLE-CARDS-END -->', neidiItems, '内地财税');
syncCards('<!-- SYNC-HK-CARDS-START -->', '<!-- SYNC-HK-CARDS-END -->', hkItems, '香港业务');
syncCards('<!-- SYNC-AMAZON-CARDS-START -->', '<!-- SYNC-AMAZON-CARDS-END -->', amazonItems, '亚马逊业务');

fs.writeFileSync(INDEX, html, 'utf8');

const written = (html.match(/class="article-item/g) || []).length;
console.log('已同步 #article-list 静态卡片：' + neidiItems.length + ' 张（仅内地文章）');

// ---------- 校验链接可达 ----------
let dead = 0;
[...neidiItems, ...hkItems, ...amazonItems].forEach((it) => {
  if (!fs.existsSync(path.join(ROOT, it.url))) {
    console.log('  ✗ 死链: ' + it.url);
    dead++;
  }
});
console.log('死链: ' + dead);
