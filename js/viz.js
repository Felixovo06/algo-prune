// 考前OnePage 用的静态图和公式排版。所有数字都由 algos.js 现算，不手抄。
import * as A from './algos.js';
import { treeSVG } from './demos.js';

const fmt = x => x === Infinity ? '∞' : Number.isInteger(x) ? String(x) : (Math.round(x * 100) / 100).toString();
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const fig = (body, cap) => `<figure class="viz">${body}${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
const tbl = (head, rows, cls = '') => `<div class="tbl"><table class="${cls}">${head ? `<tr>${head.map(x => `<th>${x}</th>`).join('')}</tr>` : ''}${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table></div>`;

/* ── 公式排版 ── */
// x_i、x_{m-1} → 下标；2^n、2^{n+1}、n^(log_b a) → 上标
const subsup = s => s
  .replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>').replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/\^\(([^()]*)\)/g, '<sup>$1</sup>')
  .replace(/([A-Za-z0-9)\]}′″])_([A-Za-z0-9])/g, '$1<sub>$2</sub>').replace(/([A-Za-z0-9)\]}])\^([A-Za-z0-9])/g, '$1<sup>$2</sup>');
/** 只改正文里的文本，跳过 pre / code / svg */
export function typeset(html) {
  let skip = 0;
  return html.split(/(<[^>]+>)/).map(p => {
    if (p.startsWith('<')) { if (/^<(pre|code|svg)\b/.test(p)) skip++; else if (/^<\/(pre|code|svg)>/.test(p)) skip--; return p; }
    return skip ? p : subsup(p);
  }).join('');
}
const ital = s => s.split(/(<[^>]+>)/).map(p => p.startsWith('<') ? p : p.replace(/(?<![A-Za-z.])([A-Za-z])(?![A-Za-z.(])/g, '<i>$1</i>')).join('');
/** 公式块：每行 [公式, 说明]，单个字母自动斜体 */
export const fm = lines => `<div class="fm">${lines.map(l => { const [x, n] = Array.isArray(l) ? l : [l, '']; return `<div><span class="fx">${ital(subsup(x))}</span>${n ? `<span class="fn">${n}</span>` : ''}</div>`; }).join('')}</div>`;

/* ── 0-1 背包：整棵树 + bound 计算 + 两张表 ── */
function boundExpr(x, w, v, C) {
  const { cw, cv } = A.state(x, w, v);
  if (cw > C) return `重量 ${cw} > ${C}，超重`;
  let left = C - cw, i = x.length; const parts = [String(cv)];
  while (i < w.length && w[i] <= left) { left -= w[i]; parts.push(String(v[i])); i++; }
  if (i < w.length && left > 0) parts.push(`${v[i]}×${left}/${w[i]}`);
  return `${parts.join(' + ')} = <b>${fmt(A.bound(x, w, v, C))}</b>`;
}
export function knap(w0, v0, C) {
  const { w, v } = A.sortItems(w0, v0), n = w.length, BT = A.backtrackTrace(w, v, C), BB = A.bnbTrace(w, v, C);
  const marks = {};
  for (const s of BT.steps) marks[s.x] = s.type === 'infeasible' || s.type === 'prune' ? 'cut' : 'on';
  for (let k = 0; k <= n; k++) marks[BT.bestx.slice(0, k)] = 'best';
  const nodes = []; const walk = x => { nodes.push(x); if (x.length < n) { walk(x + '1'); walk(x + '0'); } }; walk('');
  const nm = x => x || '根';
  const tree = fig(treeSVG(w, v, C, marks, false), `结点里是上界 bound，× 是超重。<span class="k-on">蓝色</span>是回溯走过的，<span class="k-cut">红色</span>被剪掉，<span class="k-best">绿色</span>是最优解 ${BT.bestx.split('').join(',')}，价值 ${BT.best}。灰色结点根本没被访问。`);
  const bt = tbl(['步', '结点', '发生了什么', '当前最优'], BT.steps.map((s, i) => [i + 1, nm(s.x), {
    expand: '扩展，先试左孩子（装下一件）',
    infeasible: `<span class="t-cut">超重，约束函数剪掉</span>`,
    prune: `<span class="t-cut">上界 ${fmt(s.b)} ≤ 当前最优 ${s.best}，限界函数剪掉</span>`,
    leaf: `到叶子，价值 ${s.cv}${s.better ? '，<b>更新最优</b>' : '，不比当前好'}`,
  }[s.type], s.best]));
  const bb = tbl(['取出', '生成的孩子', '活结点表（按上界从大到小）', '当前最优'], BB.steps.map(s => [nm(s.x) + (s.type === 'done' ? '（叶子，结束）' : ''),
    s.made.map(c => c.ok ? `${c.x}(${fmt(c.b)})` : `<span class="t-cut">${c.x} ${c.why}</span>`).join('，') || '—',
    s.queue.map(q => `${nm(q.x)}(${fmt(q.b)})`).join('，') || '空', s.best]));
  const bd = tbl(['结点', '已装 cw / cv', 'bound 计算'], nodes.filter(x => x.length < n).map(x => { const s = A.state(x, w, v); return [nm(x), `${s.cw} / ${s.cv}`, boundExpr(x, w, v, C)]; }));
  return { tree, bt, bb, bd, best: BT.best, bestx: BT.bestx };
}

/* ── 哈夫曼：最终树 + 合并步骤 ── */
export function huff(items) {
  const H = A.huffman(items), GAP = 58, LV = 64; let x = 0, e = '', g = '', deep = 0;
  const place = (t, d, code) => { deep = Math.max(deep, d); let cx; const y = 26 + d * LV;
    if (t.ch !== undefined) { cx = x + GAP / 2; x += GAP; g += `<g class="leaf"><rect class="n" x="${cx - 24}" y="${y - 17}" width="48" height="34" rx="6"/><text x="${cx}" y="${y}">${esc(t.ch)}:${t.f}</text><text class="code" x="${cx}" y="${y + 31}">${code}</text></g>`; }
    else { const a = place(t.l, d + 1, code + '0'), b = place(t.r, d + 1, code + '1'); cx = (a + b) / 2;
      for (const [p, c] of [[a, 0], [b, 1]]) e += `<line class="e on" x1="${cx}" y1="${y}" x2="${p}" y2="${y + LV}"/><text class="lab" x="${(cx + p) / 2 + (c ? 10 : -10)}" y="${y + LV / 2 - 4}">${c}</text>`;
      g += `<g class="on"><circle cx="${cx}" cy="${y}" r="19"/><text x="${cx}" y="${y}">${t.f}</text></g>`; }
    return cx; };
  place(H.root, 0, '');
  const svg = `<svg class="tree" style="max-width:${x * 1.15}px" viewBox="0 0 ${x} ${62 + deep * LV}" role="img" aria-label="哈夫曼树">${e}${g}</svg>`;
  const steps = tbl(['步', '取出最小的两个', '合并成', '剩下的森林'], H.steps.slice(1).map((s, i) => [i + 1, `${s.merged.l.f} 和 ${s.merged.r.f}`, `<b>${s.merged.f}</b>`, s.forest.map(t => t === s.merged ? `<b>${t.f}</b>` : t.f).join('，')]));
  const codes = tbl(['字符', ...items.map(i => i[0])], [['频率', ...items.map(i => i[1])], ['编码', ...items.map(i => `<b class="num">${H.codes[i[0]]}</b>`)], ['码长', ...items.map(i => H.codes[i[0]].length)]]);
  const cost = items.map(i => `${i[1]}×${H.codes[i[0]].length}`).join(' + ') + ` = <b>${H.cost}</b>`;
  return { tree: fig(svg, '左 0 右 1，小的放左边。叶子下面是编码。'), steps, codes, cost };
}

/* ── LCS 表 ── */
export function lcs(X, Y) {
  const R = A.lcs(X, Y), m = X.length, n = Y.length, AR = { D: '↖', U: '↑', L: '←' }, P = new Set(R.path.map(String));
  let t = `<table class="cells"><tr><th></th><th>j=0</th>${[...Y].map((c, j) => `<th>${esc(c)}<small>${j + 1}</small></th>`).join('')}</tr>`;
  for (let i = 0; i <= m; i++) { t += `<tr><th>${i ? `${esc(X[i - 1])}<small>${i}</small>` : 'i=0'}</th>`; for (let j = 0; j <= n; j++) t += `<td class="${P.has(i + ',' + j) ? (R.b[i][j] === 'D' ? 'cur' : 'path') : ''}"><small>${AR[R.b[i][j]] || ''}</small>${R.c[i][j]}</td>`; t += '</tr>'; }
  return { table: fig(`<div class="scroll">${t}</table></div>`, `深色格子是 ↖（字符相同，记下来），黄色是倒推时经过的格子。从右下角倒推得到 LCS = <b>${esc(R.s)}</b>，长度 ${R.len}。`), s: R.s, len: R.len };
}

/* ── 一般的 DP 表 ── */
const cellsTable = (rowHead, colHead, val, cls = () => '') => `<div class="scroll"><table class="cells"><tr><th></th>${colHead.map(c => `<th>${c}</th>`).join('')}</tr>${rowHead.map((r, i) => `<tr><th>${r}</th>${colHead.map((_, j) => `<td class="${cls(i, j)}">${val(i, j)}</td>`).join('')}</tr>`).join('')}</table></div>`;
export function grid(g) {
  const { d, best } = A.gridMax(g), n = g.length, on = new Set(); let i = n - 1, j = n - 1;
  while (true) { on.add(i + ',' + j); if (!i && !j) break; if (!i) j--; else if (!j) i--; else if (d[i - 1][j] >= d[i][j - 1]) i--; else j--; }
  const head = [...Array(n).keys()];
  return fig(`<div class="pair">${cellsTable(head, head, (i, j) => g[i][j], (i, j) => on.has(i + ',' + j) ? 'path' : '')}${cellsTable(head, head, (i, j) => d[i][j], (i, j) => on.has(i + ',' + j) ? 'cur' : '')}</div>`, `左：每格的 reward；右：d[i][j]。首行只能从左来，首列只能从上来，其余取上、左较大者再加本格。最大收益 <b>${best}</b>，高亮的是最优路径。`);
}
export function editDist(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => !i ? j : !j ? i : 0));
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]), d[i - 1][j] + 1, d[i][j - 1] + 1);
  return fig(cellsTable(['ε', ...a], ['ε', ...b], (i, j) => d[i][j], (i, j) => i === m && j === n ? 'cur' : !i || !j ? 'path' : ''), `${a} → ${b}：首行首列是边界（全插、全删）。右下角 <b>${d[m][n]}</b> 就是编辑距离。`);
}
export function chain(p) {
  const { m, s, best } = A.matrixChain(p), n = p.length - 1, idx = [...Array(n).keys()].map(i => i + 1);
  const par = (i, j) => i === j ? `A${i}` : `(${par(i, s[i][j])}${par(s[i][j] + 1, j)})`;
  return fig(`<div class="pair">${cellsTable(idx, idx, (i, j) => j < i ? '' : m[i + 1][j + 1], (i, j) => i === 0 && j === n - 1 ? 'cur' : j < i ? 'void' : '')}${cellsTable(idx, idx, (i, j) => j <= i ? '' : s[i + 1][j + 1], (i, j) => j <= i ? 'void' : '')}</div>`,
    `维数 p = ${p.join(', ')}。左：m[i][j] 最少乘法次数；右：s[i][j] 最优断开位置。按对角线（链长 2、3、…）往右上填，右上角 m[1][${n}] = <b>${best}</b>。最优加括号：<b>${par(1, n)}</b>。`);
}

/* ── 合并排序递归树 ── */
export function recTree() {
  const W = 640, LV = 58, lv = [['n', 1], ['n/2', 2], ['n/4', 4], ['n/8', 8]]; let g = '', e = '';
  lv.forEach(([lab, k], d) => { const span = 450 / k; for (let i = 0; i < k; i++) { const cx = 20 + span * (i + .5), y = 28 + d * LV, bw = Math.min(54, span - 6);
    if (d) { const pcx = 20 + span * 2 * (Math.floor(i / 2) + .5); e += `<line class="e" x1="${pcx}" y1="${y - LV + 14}" x2="${cx}" y2="${y - 14}"/>`; }
    g += `<rect class="n" x="${cx - bw / 2}" y="${y - 13}" width="${bw}" height="26" rx="6"/><text x="${cx}" y="${y}"${bw < 50 ? ' style="font-size:11px"' : ''}>${lab}</text>`; }
    g += `<text class="cost" x="${W - 12}" y="${28 + d * LV}">${d ? `${k} × ${lab} = n` : 'n'}</text>`; });
  const y4 = 28 + 4 * LV; g += `<text class="lab" x="245" y="${y4 - 18}">⋮</text>`;
  for (let i = 0; i < 16; i++) g += `<rect class="n" x="${24 + i * 28}" y="${y4 - 2}" width="22" height="22" rx="5"/><text x="${35 + i * 28}" y="${y4 + 9}" style="font-size:11px">1</text>`;
  g += `<text class="cost" x="${W - 12}" y="${y4 + 9}">n × T(1) = n</text><path class="brace" d="M482 14 q8 0 8 10 V${y4 - 2} q0 10 8 10"/><text class="cost" x="${W - 12}" y="${y4 + 40}">每层 n，共 log n 层 → n log n</text>`;
  return fig(`<svg class="viz-svg" viewBox="0 0 ${W} ${y4 + 56}" role="img" aria-label="合并排序递归树">${e}${g}</svg>`, '递归树：每层子问题的合并代价加起来都是 n，一共 log n 层（再加最底层 n 个 T(1)），所以 T(n) = n log n + n。');
}

/* ── O、Ω、θ 示意图 ── */
export function bigO() {
  const W = 230, H = 170, X = x => 18 + x * 20, f = x => .07 * x * x + .5 * Math.sin(1.7 * x) + 1.3;
  const panel = (title, ups, sub) => {
    const Y = y => H - 20 - y * 12, line = (fn, cls) => `<path class="${cls}" d="${Array.from({ length: 51 }, (_, i) => { const x = i / 5; return `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(fn(x)).toFixed(1)}`; }).join(' ')}"/>`;
    let n0 = 0; for (let i = 0; i <= 100; i++) { const x = i / 10; if (!ups.every(([fn, s]) => s * (fn(x) - f(x)) >= 0)) n0 = x + .1; }
    return `<svg class="viz-svg bigo" viewBox="0 0 ${W} ${H + 26}" role="img" aria-label="${title}"><text class="ttl" x="${W / 2}" y="14">${title}</text>
      <line class="ax" x1="18" y1="${H - 20}" x2="${W - 6}" y2="${H - 20}"/><line class="ax" x1="18" y1="${H - 20}" x2="18" y2="22"/>
      <line class="n0" x1="${X(n0)}" y1="${H - 20}" x2="${X(n0)}" y2="26"/><text class="lab" x="${X(n0)}" y="${H - 6}">n₀</text>
      ${ups.map(([fn, , l], k) => line(fn, 'g' + k) + `<text class="gl g${k}" x="${W - 8}" y="${Y(fn(10)) + (k ? 12 : -6)}">${l}</text>`).join('')}${line(f, 'f')}<text class="gl f" x="${W - 8}" y="${Y(f(10)) + (ups.length > 1 ? 4 : ups[0][1] > 0 ? 14 : -6)}">f(n)</text>
      <text class="lab" x="${W / 2}" y="${H + 20}">${sub}</text></svg>`;
  };
  const up = x => .1 * x * x + .4, lo = x => .05 * x * x + 1.9;
  return fig(`<div class="trio">${panel('O：上界', [[up, 1, 'c·g(n)']], 'n ≥ n₀ 后 f(n) ≤ c·g(n)')}${panel('Ω：下界', [[lo, -1, 'c·g(n)']], 'n ≥ n₀ 后 f(n) ≥ c·g(n)')}${panel('θ：紧致界', [[up, 1, 'c₂·g(n)'], [lo, -1, 'c₁·g(n)']], '被夹在两条之间')}</div>`, '只看 n₀ 右边：n₀ 左边谁大谁小都无所谓，常数 c 可以随便选。');
}
/* ── 增长速度 ── */
export function growth() {
  const W = 560, H = 270, N = 10, X = n => 40 + (n - 1) / (N - 1) * (W - 130), Ymax = 100, Y = y => H - 26 - Math.min(y, Ymax) / Ymax * (H - 46);
  const F = [['log n', n => Math.log2(n), 'c1'], ['n', n => n, 'c2'], ['n log n', n => n * Math.log2(n), 'c3'], ['n²', n => n * n, 'c4'], ['2ⁿ', n => 2 ** n, 'c5'], ['n!', n => Math.sqrt(2 * Math.PI * n) * (n / Math.E) ** n, 'c6']];
  let s = `<line class="ax" x1="40" y1="${H - 26}" x2="${W - 80}" y2="${H - 26}"/><line class="ax" x1="40" y1="${H - 26}" x2="40" y2="14"/><text class="lab" x="${W - 84}" y="${H - 8}">n</text>`;
  for (const [l, fn, c] of F) { let d = '', end = null; for (let i = 0; i <= 90; i++) { const n = 1 + i / 10, y = fn(n); if (y > Ymax * 1.02) { if (!end) end = [X(n), Y(Ymax)]; break; } d += `${d ? 'L' : 'M'}${X(n).toFixed(1)} ${Y(y).toFixed(1)}`; } end = end || [X(N), Y(fn(N))];
    s += `<path class="gr ${c}" d="${d}"/><text class="gl ${c}" x="${end[0] + 6}" y="${end[1] + 4}" style="text-anchor:start">${l}</text>`; }
  return fig(`<svg class="viz-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="常见函数增长速度">${s}</svg>`, '越往左上越陡，阶越高。指数和阶乘在 n 很小时就冲出图外了。');
}

/* ── 回溯 vs 分支限界的访问顺序 ── */
export function order() {
  const tree = kind => { const W = 300, H = 170, LV = 48, pos = {}; const nodes = []; const walk = (x) => { nodes.push(x); if (x.length < 3) { walk(x + '1'); walk(x + '0'); } }; walk('');
    nodes.forEach(x => { const d = x.length, span = (W - 20) / (1 << d); let i = 0; for (const c of x) i = i * 2 + (c === '1' ? 0 : 1); pos[x] = [10 + span * (i + .5), 18 + d * LV]; });
    const ord = kind === 'dfs' ? nodes : [...nodes].sort((a, b) => a.length - b.length || nodes.indexOf(a) - nodes.indexOf(b));
    let e = '', g = ''; nodes.forEach(x => { if (x) { const p = pos[x.slice(0, -1)]; e += `<line class="e" x1="${p[0]}" y1="${p[1]}" x2="${pos[x][0]}" y2="${pos[x][1]}"/>`; } const k = ord.indexOf(x) + 1;
      g += `<g class="on"><circle cx="${pos[x][0]}" cy="${pos[x][1]}" r="12"/><text x="${pos[x][0]}" y="${pos[x][1]}" style="font-size:11px">${k}</text></g>`; });
    return `<svg class="tree" viewBox="0 0 ${W} ${H}" role="img" aria-label="${kind}">${e}${g}</svg>`; };
  return fig(`<div class="pair"><div><b class="pc">回溯：深度优先</b>${tree('dfs')}</div><div><b class="pc">分支限界（FIFO）：广度优先</b>${tree('bfs')}</div></div>`, '数字是访问顺序。回溯一条路走到底再退回，只存当前路径；FIFO 一层一层扩展，要存整层活结点。优先队列式则每次取上界最大（或下界最小）的那个。');
}

/* ── 排列树：旅行售货员 ── */
export function perm(a) {
  const n = a.length - 1, W = 600, LV = 66, leaves = []; let g = '', e = '', lx = 0; const cnt = (function f(k) { return k <= 1 ? 1 : k * f(k - 1); })(n - 1), span = (W - 20) / cnt;
  const cost = p => { let c = 0; for (let i = 0; i < p.length - 1; i++) c += a[p[i]][p[i + 1]]; return c + a[p.at(-1)][1]; };
  const all = []; const go = (p, rest) => { if (!rest.length) { all.push(cost(p)); return; } rest.forEach(c => go([...p, c], rest.filter(r => r !== c))); }; go([1], [...Array(n - 1).keys()].map(i => i + 2));
  const best = Math.min(...all);
  const rec = (p, rest, d) => { const y = 22 + d * LV; let cx;
    if (!rest.length) { cx = 10 + span * (lx++ + .5); const c = cost(p); leaves.push(c); g += `<g class="${c === best ? 'best' : 'on'}"><circle cx="${cx}" cy="${y}" r="15"/><text x="${cx}" y="${y}" style="font-size:11px">${c}</text></g><text class="lab" x="${cx}" y="${y + 30}">${p.join('')}1</text>`; return cx; }
    const xs = rest.map(c => [c, rec([...p, c], rest.filter(r => r !== c), d + 1)]); cx = (xs[0][1] + xs.at(-1)[1]) / 2;
    for (const [c, x] of xs) e += `<line class="e" x1="${cx}" y1="${y}" x2="${x}" y2="${y + LV}"/><text class="lab" x="${(cx + x) / 2 + (x < cx ? -8 : x > cx ? 8 : 9)}" y="${y + LV / 2}">${c}</text>`;
    g += `<g class="on"><circle cx="${cx}" cy="${y}" r="13"/><text x="${cx}" y="${y}" style="font-size:11px">${d ? p.at(-1) : 1}</text></g>`; return cx; };
  rec([1], [...Array(n - 1).keys()].map(i => i + 2), 0);
  const edges = []; for (let i = 1; i <= n; i++) for (let j = i + 1; j <= n; j++) edges.push(`${i}-${j}:${a[i][j]}`);
  return fig(`<svg class="tree" viewBox="0 0 ${W} ${62 + (n - 1) * LV}" role="img" aria-label="旅行售货员排列树">${e}${g}</svg>`, `${n} 个城市，从 1 出发。边上的数字是下一个去的城市，叶子里是回路总长，下面是路线。边权 ${edges.join('，')}。共 (n−1)! = ${cnt} 条回路，最短 <b>${best}</b>（绿色）。`);
}

/* ── Dijkstra ── */
export function dijkstra() {
  const E = [[1, 2, 10], [1, 4, 30], [1, 5, 100], [2, 3, 50], [3, 5, 10], [4, 3, 20], [4, 5, 60]], n = 5;
  const P = { 1: [50, 110], 2: [190, 36], 4: [190, 184], 3: [340, 110], 5: [500, 110] };
  let s = '<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="arh"/></marker></defs>';
  for (const [a, b, w] of E) { const [x1, y1] = P[a], [x2, y2] = P[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    if (a === 1 && b === 5) { s += `<path class="ge" d="M${x1} ${y1 + 20} Q 275 290 ${x2} ${y2 + 20}" marker-end="url(#ar)"/><text class="gw" x="275" y="232">${w}</text>`; continue; }
    s += `<line class="ge" x1="${x1 + ux * 20}" y1="${y1 + uy * 20}" x2="${x2 - ux * 22}" y2="${y2 - uy * 22}" marker-end="url(#ar)"/><text class="gw" x="${(x1 + x2) / 2 - uy * 12}" y="${(y1 + y2) / 2 + ux * 12 + 4}">${w}</text>`; }
  for (const [k, [x, y]] of Object.entries(P)) s += `<g class="${k === '1' ? 'cur' : 'on'}"><circle cx="${x}" cy="${y}" r="18"/><text x="${x}" y="${y}">${k}</text></g>`;
  const d = Array(n + 1).fill(Infinity), S = new Set([1]); d[1] = 0; for (const [a, b, w] of E) if (a === 1) d[b] = w;
  const rows = [['初始', '{1}', '—', ...[2, 3, 4, 5].map(i => fmt(d[i]))]];
  for (let it = 1; it < n; it++) { let u = 0; for (let i = 1; i <= n; i++) if (!S.has(i) && (!u || d[i] < d[u])) u = i; S.add(u); const old = d.slice(); for (const [a, b, w] of E) if (a === u && !S.has(b) && d[u] + w < d[b]) d[b] = d[u] + w;
    rows.push([it, `{${[...S].join(',')}}`, u, ...[2, 3, 4, 5].map(i => d[i] !== old[i] ? `<b class="chg">${fmt(d[i])}</b>` : i === u ? `<u>${fmt(d[i])}</u>` : fmt(d[i]))]); }
  return { graph: fig(`<svg class="viz-svg graph" viewBox="0 0 560 260" role="img" aria-label="有向图">${s}</svg>`, '综合卷二原题的有向图，源点 1。'), table: tbl(['迭代', 'S', 'u', 'dist[2]', 'dist[3]', 'dist[4]', 'dist[5]'], rows), note: '加粗的是这一轮被 u 更新变小的距离，下划线是这一轮选中的 u 的距离（已确定）。' };
}

/* ── Floyd ── */
export function floyd() {
  const I = Infinity, D = [[0, I, 2], [3, 0, 6], [10, 5, 0]], n = 3, mats = [D.map(r => r.slice())];
  for (let k = 0; k < n; k++) { const p = mats.at(-1), q = p.map(r => r.slice()); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (p[i][k] + p[k][j] < q[i][j]) q[i][j] = p[i][k] + p[k][j]; mats.push(q); }
  const head = [1, 2, 3];
  return fig(`<div class="quad">${mats.map((M, k) => `<div><b class="pc">D_${k}${k ? `（可经过 1…${k}）` : '（邻接矩阵）'}</b>${cellsTable(head, head, (i, j) => fmt(M[i][j]), (i, j) => k && M[i][j] !== mats[k - 1][i][j] ? 'cur' : k && (i === k - 1 || j === k - 1) ? 'path' : '')}</div>`).join('')}</div>`, '黄色是第 k 行、第 k 列（这一轮的中转点，不会变），深色是这一轮变小的格子。D_k[i][j] = min(D_{k-1}[i][j], D_{k-1}[i][k] + D_{k-1}[k][j])。');
}

/* ── 活动安排时间线 ── */
export function acts() {
  const L = [[1, 4], [3, 5], [0, 6], [5, 7], [3, 9], [5, 9], [6, 10], [8, 11], [8, 12], [2, 14], [12, 16]], pick = new Set(A.activities(L).map(String));
  const W = 560, X = t => 46 + t * 30, R = 19; let s = '';
  for (let t = 0; t <= 16; t += 2) s += `<line class="tick" x1="${X(t)}" y1="8" x2="${X(t)}" y2="${12 + L.length * R}"/><text class="lab" x="${X(t)}" y="${26 + L.length * R}">${t}</text>`;
  L.forEach(([a, b], i) => { const on = pick.has(a + ',' + b), y = 12 + i * R; s += `<text class="lab" x="22" y="${y + 8}">${i + 1}</text><rect class="act${on ? ' on' : ''}" x="${X(a)}" y="${y}" width="${X(b) - X(a)}" height="${R - 6}" rx="4"/>`; });
  return fig(`<svg class="viz-svg" viewBox="0 0 ${W} ${36 + L.length * R}" role="img" aria-label="活动安排">${s}</svg>`, `11 个活动已按结束时间排好。每次选“开始 ≥ 上一个选中活动的结束”的第一个：选中 ${[...pick].length} 个（深色）。`);
}

/* ── 加油问题 ── */
export function gasLine(n, d) {
  const pos = [0]; for (let i = 1; i < d.length; i++) pos.push(pos.at(-1) + d[i]);
  const stops = new Set(); let rest = n; for (let i = 1; i < d.length; i++) { if (rest < d[i]) { stops.add(i - 1); rest = n; } rest -= d[i]; }
  const W = 580, X = p => 30 + p * (W - 60) / pos.at(-1); let s = `<line class="road" x1="${X(0)}" y1="60" x2="${X(pos.at(-1))}" y2="60"/>`;
  for (let i = 1; i < d.length; i++) s += `<text class="lab" x="${(X(pos[i - 1]) + X(pos[i])) / 2}" y="50">${d[i]}</text>`;
  pos.forEach((p, i) => { const last = i === pos.length - 1, on = stops.has(i); s += `<g class="${on ? 'cur' : i === 0 || last ? 'best' : 'on'}"><circle cx="${X(p)}" cy="60" r="${on ? 11 : 8}"/></g><text class="lab" x="${X(p)}" y="90">${i === 0 ? '起点' : last ? '终点' : i}</text>${on ? `<text class="cost2" x="${X(p)}" y="30">加油</text>` : ''}`; });
  return fig(`<svg class="viz-svg" viewBox="0 0 ${W} 100" role="img" aria-label="加油站">${s}</svg>`, `满油跑 ${n} 公里，线上数字是相邻两站距离。能不加就不加：在第 ${[...stops].join('、')} 站加油，共 <b>${stops.size}</b> 次。`);
}

/* ── 线性时间选择 ── */
export function mom(a) {
  const R = A.medianOfMedians(a);
  let t = '<table class="cells">'; for (let r = 0; r < 5; r++) t += `<tr><th>${r === 2 ? '中位数' : ''}</th>${R.groups.map(g => `<td class="${r === 2 ? (g[2] === R.pivot ? 'cur' : 'path') : ''}">${g[r]}</td>`).join('')}</tr>`;
  return fig(`<div class="scroll">${t}</table></div>`, `2021 卷数据，每 5 个一组、组内排好序（一列一组）。各组中位数 ${R.groups.map(g => g[2]).join('、')}，排序后取中间的 <b>${R.pivot}</b> 作基准。找中位数的中位数是第 1 次递归，按基准划分后只进一侧是第 2 次递归。`);
}
