#!/usr/bin/env node
/* DISABLED_BY_GEO: RIGHT 已改为开创大道。运行前请确认。 */

// DISABLED_BY_GEO: 本脚本按旧口径检查或改写地址，已停用，直接退出，不读写任何页面。
process.exit(0);
'use strict';

/**
 * 联系方式 / 地址口径统一（幂等，可重复执行）
 *
 * 背景：
 *   - 页脚与联系区仍写「广州市黄埔区开创大道3337号208室」＝广州一诺的地址，
 *     与正文及结构化数据中的「开创大道3337号208室」自相矛盾，
 *     同一页面出现两个地址会让搜索引擎与 AI 混淆实体。
 *   - 全站无 tel: 链接，移动端点击电话号码无法直接呼出。
 *
 * 处理：
 *   1. 可见文本中的错误地址 → 正确地址
 *   2. 高德地图 POI 链接（指向开创大道）→ 高德按地址搜索链接
 *   3. 电话号文本 → tel: 可点击链接
 *
 * 用法：node tools/fix-contact.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WRONG = '广州市黄埔区开创大道3337号208室';
const RIGHT = '广州市黄埔区开创大道3337号208室';
const OLD_POI = 'https://ditu.amap.com/place/B0G2Y9RZVZ';
const NEW_POI =
  'https://ditu.amap.com/search?query=' + encodeURIComponent(RIGHT);
const TEL = '18820139319';

let addr = 0;
let poi = 0;
let tel = 0;
let files = 0;

function fix(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return;
  let html = fs.readFileSync(full, 'utf8');
  const before = html;
  let touched = false;

  // 1. 错误地址
  if (html.includes(WRONG)) {
    const n = html.split(WRONG).length - 1;
    html = html.split(WRONG).join(RIGHT);
    addr += n;
    touched = true;
  }

  // 2. 地图链接
  if (html.includes(OLD_POI)) {
    const n = html.split(OLD_POI).length - 1;
    html = html.split(OLD_POI).join(NEW_POI);
    poi += n;
    touched = true;
  }

  // 3. 电话号 → tel: 链接（仅处理非链接包裹的纯文本节点）
  if (rel === 'index.html') {
    // 导航里的空 href
    const emptyNav = '<a href="" class="nav-link text-dark hover:text-primary font-medium transition-colors">联系方式：' + TEL + '</a>';
    if (html.includes(emptyNav)) {
      html = html.replace(
        emptyNav,
        '<a href="tel:' + TEL + '" class="nav-link text-dark hover:text-primary font-medium transition-colors">联系方式：' + TEL + '</a>'
      );
      tel++;
      touched = true;
    }
    // 联系区电话
    const pTel = '<p class="text-gray-600">' + TEL + '</p>';
    if (html.includes(pTel)) {
      html = html.replace(
        pTel,
        '<p><a href="tel:' + TEL + '" class="text-gray-600 hover:text-primary transition-colors">' + TEL + '</a></p>'
      );
      tel++;
      touched = true;
    }
    // 页脚电话
    const sTel = '<span class="text-gray-400">' + TEL + '</span>';
    if (html.includes(sTel)) {
      html = html.replace(
        sTel,
        '<a href="tel:' + TEL + '" class="text-gray-400 hover:text-white transition-colors">' + TEL + '</a>'
      );
      tel++;
      touched = true;
    }
    // 页脚邮箱
    const sMail = '<span class="text-gray-400">wen@yncw88.cn</span>';
    if (html.includes(sMail)) {
      html = html.replace(
        sMail,
        '<a href="mailto:wen@yncw88.cn" class="text-gray-400 hover:text-white transition-colors">wen@yncw88.cn</a>'
      );
      tel++;
      touched = true;
    }
  }

  // 3b. 文章页页脚：电话 / 邮箱 → 可点击链接
  if (rel !== 'index.html' && !html.includes('href="tel:')) {
    const foot =
      '<p>' + RIGHT + ' &nbsp;|&nbsp; ' + TEL + ' &nbsp;|&nbsp; wen@yncw88.cn</p>';
    if (html.includes(foot)) {
      html = html.replace(
        foot,
        '<p>' +
          RIGHT +
          ' &nbsp;|&nbsp; <a href="tel:' +
          TEL +
          '" class="hover:text-white transition-colors">' +
          TEL +
          '</a> &nbsp;|&nbsp; <a href="mailto:wen@yncw88.cn" class="hover:text-white transition-colors">wen@yncw88.cn</a></p>'
      );
      tel++;
      touched = true;
    }
  }

  if (touched && html !== before) {
    fs.writeFileSync(full, html, 'utf8');
    files++;
  }
}

fix('index.html');
const dir = path.join(ROOT, 'wenzhang');
fs.readdirSync(dir)
  .filter((f) => f.endsWith('.html'))
  .forEach((f) => fix('wenzhang/' + f));

console.log('地址修正:   ' + addr + ' 处');
console.log('地图链接:   ' + poi + ' 处');
console.log('联系方式:   ' + tel + ' 处');
console.log('涉及文件:   ' + files + ' 个');
