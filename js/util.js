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
  modal({ title, body, footer, size, onMount, locked }) {
    const root = document.getElementById('modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-mask';
    wrap.innerHTML = `<div class="modal ${size || ''}" role="dialog"><div class="modal-h"><h3>${U.esc(title)}</h3><button class="x" data-close>×</button></div><div class="modal-b">${body}</div>${footer !== false ? `<div class="modal-f">${footer || '<button class="btn" data-close>取消</button><button class="btn primary" data-ok>确定</button>'}</div>` : ''}</div>`;
    root.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (locked) return; if (e.target === wrap || e.target.closest('[data-close]')) close(); });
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

/* 同步 SHA-256（用于本地密码散列，不保存明文密码） */
U.sha256 = (function () {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  return function (str) {
    const bytes = Array.from(new TextEncoder().encode(str));
    const bitLen = bytes.length * 8;
    bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bitLen >>> (i * 8)) & 0xff);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);
    for (let o = 0; o < bytes.length; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) { const s0 = r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10); W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  };
})();
U.hashPwd = (email, pwd) => U.hashFromDigest(email, U.sha256(pwd));
U.hashFromDigest = (email, digest) => U.sha256('yonlink:' + String(email).toLowerCase() + ':' + digest);
/* 密码复杂度策略 */
U.PWD_RULE = '至少 10 位，须同时包含大写字母、小写字母、数字和特殊字符，不能包含账号名，不能有 3 个及以上连续相同字符';
U.checkPwd = (pwd, email) => {
  pwd = pwd || '';
  if (pwd.length < 10) return '密码长度至少 10 位';
  if (pwd.length > 64) return '密码长度不能超过 64 位';
  if (!/[A-Z]/.test(pwd)) return '密码须包含大写字母';
  if (!/[a-z]/.test(pwd)) return '密码须包含小写字母';
  if (!/[0-9]/.test(pwd)) return '密码须包含数字';
  if (!/[^A-Za-z0-9]/.test(pwd)) return '密码须包含特殊字符';
  if (/\s/.test(pwd)) return '密码不能包含空格';
  if (/(.)\1\1/.test(pwd)) return '密码不能有 3 个及以上连续相同字符';
  const name = String(email || '').split('@')[0].toLowerCase();
  if (name.length >= 3 && pwd.toLowerCase().includes(name)) return '密码不能包含账号名';
  return '';
};
U.ymd = d => { d = new Date(d); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
U.dtLocal = ts => { const d = new Date(ts); return `${U.ymd(d)}T${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`; };
