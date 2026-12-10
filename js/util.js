/* 工具函数 */
const U = {
  esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  uid(prefix) { return (prefix || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
  now() { return Date.now(); },
  pad(n) { return String(n).padStart(2, '0'); },
  fmt(ts, withTime = true) {
    if (!ts) return '-';
    const d = new Date(ts);
    const s = `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`;
    return withTime ? `${s} ${U.pad(d.getHours())}:${U.pad(d.getMinutes())}` : s;
  },
  ago(ts) {
    if (!ts) return '-';
    const diff = (Date.now() - ts) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + ' 天前';
    return U.fmt(ts, false);
  },
  dur(ms) {
    const neg = ms < 0; ms = Math.abs(ms);
    const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    let s = d > 0 ? `${d}天${h % 24}小时` : h > 0 ? `${h}小时${m % 60}分` : `${m}分钟`;
    return neg ? '-' + s : s;
  },
  colors: ['#1f6feb', '#1a9f5c', '#e8890c', '#7b4fd6', '#d93838', '#0e9aa7', '#c2410c', '#4f46e5', '#be185d', '#0f766e'],
  avatar(name, size) {
    name = name || '?';
    let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const col = U.colors[h % U.colors.length];
    return `<span class="avatar ${size || ''}" style="background:${col}" title="${U.esc(name)}">${U.esc(name[0])}</span>`;
  },
  toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    document.getElementById('toast-root').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  },
  modal({ title, body, footer, size, onMount }) {
    const root = document.getElementById('modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-mask';
    wrap.innerHTML = `<div class="modal ${size || ''}" role="dialog"><div class="modal-h"><h3>${U.esc(title)}</h3><button class="x" data-close>×</button></div><div class="modal-b">${body}</div>${footer !== false ? `<div class="modal-f">${footer || '<button class="btn" data-close>取消</button><button class="btn primary" data-ok>确定</button>'}</div>` : ''}</div>`;
    root.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    if (onMount) onMount(wrap, close);
    return { el: wrap, close };
  },
  confirm(msg, cb) {
    U.modal({ title: '确认', body: `<p>${U.esc(msg)}</p>`, onMount(el, close) { el.querySelector('[data-ok]').onclick = () => { close(); cb(); }; } });
  },
  formData(form) {
    const o = {};
    form.querySelectorAll('[name]').forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.multiple) o[el.name] = [...el.selectedOptions].map(x => x.value);
      else o[el.name] = el.value.trim();
    });
    return o;
  },
  opts(list, sel, emptyLabel) {
    return (emptyLabel !== undefined ? `<option value="">${U.esc(emptyLabel)}</option>` : '') +
      list.map(x => { const v = typeof x === 'object' ? x.value : x, l = typeof x === 'object' ? x.label : x; return `<option value="${U.esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${U.esc(l)}</option>`; }).join('');
  },
  downloadCSV(name, rows) {
    const csv = rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    U.saveBlob(name, blob);
    return csv;
  },
  saveBlob(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  },
  md(text) { // 极简 markdown 渲染（知识库）
    let s = U.esc(text);
    s = s.replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h1>$1</h1>');
    s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>');
    s = s.replace(/^(\d+)\. (.*)$/gm, '<div>$1. $2</div>').replace(/^- (.*)$/gm, '<div>• $1</div>');
    return s.replace(/\n\n/g, '<br><br>');
  }
};
