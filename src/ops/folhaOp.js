// Folha de impressão das OPs: "Modelo por item (OPs em cima, tabelão embaixo)".
// Porte fiel do impHtmlS do Painel de OPs v4.12, lendo os registros publicados no Firestore
// em vez da sessão do Sankhya. Mudou só a origem dos dados; o layout é o mesmo.
import { C128, LOGO_OP } from './recursosFolha';

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const fq = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const fq3 = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

export const dataCurta = (s) => (s ? String(s).slice(0, 10) : '-');

// "dd/mm/aaaa..." ou "aaaa-mm-dd..." -> "aaaammdd" (para ordenar e agrupar por dia)
export const chaveDia = (s) => {
  const t = String(s || '').slice(0, 10);
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return m[3] + m[2] + m[1];
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? m[1] + m[2] + m[3] : '';
};

export const apontado = (op) => (op.qp ? Math.max(0, (+op.qp || 0) - (+op.saldo || 0)) : 0);

function c128svg(txt, hmm, wmm) {
  txt = String(txt);
  const codes = [104];
  let s = 104;
  for (let i = 0; i < txt.length; i++) {
    let v = txt.charCodeAt(i) - 32;
    if (v < 0 || v > 94) v = 0;
    codes.push(v);
    s += v * (i + 1);
  }
  codes.push(s % 103);
  codes.push(106);
  let x = 10;
  let r = '';
  codes.forEach((c) => {
    const p = C128[c];
    for (let k = 0; k < p.length; k++) {
      const w = +p.charAt(k);
      if (k % 2 === 0) r += `<rect x="${x}" y="0" width="${w}" height="30"/>`;
      x += w;
    }
  });
  x += 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} 30" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:${wmm}mm;height:${hmm}mm;display:block" fill="#000">${r}</svg>`;
}

// Agrupa as OPs por processo (ou processo + dia de abertura), na ordem do código do processo.
export function agruparPorProcesso(ops, quebra) {
  const G = {};
  const order = [];
  ops.forEach((op) => {
    const dk = quebra === 'procdia' ? chaveDia(op.inc) || '0' : '';
    const c = op.procCod || '?';
    const k = `${c}|${dk}`;
    if (!G[k]) {
      G[k] = { c, d: op.procDesc || '', dk, a: [] };
      order.push(k);
    }
    G[k].a.push(op);
  });
  order.sort((a, b) => {
    const x = G[a];
    const y = G[b];
    return (+x.c || 9999) - (+y.c || 9999) || (x.dk < y.dk ? -1 : x.dk > y.dk ? 1 : 0);
  });
  return { G, order };
}

const tituloGrupo = (g) =>
  `${g.c} · ${g.d}${
    g.dk ? ` · Abertura ${g.dk === '0' ? 'sem data' : `${g.dk.slice(6, 8)}/${g.dk.slice(4, 6)}/${g.dk.slice(0, 4)}`}` : ''
  }`;

export function montarFolhaOps(ops, { quebra = 'proc', emitidoEm, empresaTxt = 'Todas', filtroTxt = '' } = {}) {
  const { G, order } = agruparPorProcesso(ops, quebra);
  const css =
    '@page{size:A4 portrait;margin:8mm}*{box-sizing:border-box}body{font:11px Arial,Helvetica,sans-serif;color:#000;margin:0}.bar{padding:10px 14px;background:#eef0f1;border-bottom:1px solid #ccc}.bar button{background:#0f2d69;color:#fff;border:0;padding:7px 18px;font-weight:bold;border-radius:3px;cursor:pointer}@media print{.bar{display:none}}' +
    '.sec{break-before:page;page-break-before:always}.sec:first-of-type{break-before:auto;page-break-before:auto}.ph{display:flex;align-items:center;gap:5mm;border-bottom:3px solid #0f2d69;padding-bottom:1.5mm;margin-bottom:2mm}.ph{break-after:avoid;page-break-after:avoid}.ph img{height:7.5mm;width:auto;flex:none}.ph b{font-size:20px;color:#0f2d69;flex:1}.ph span{font-size:10px;color:#333;text-align:right;max-width:75mm}' +
    '.fo{border:1.2px solid #000;margin-bottom:5mm;break-inside:avoid;page-break-inside:avoid;display:flex;flex-direction:column;width:calc(100% - 1mm)}.fo.h{height:128mm}.fo.f{height:256mm}body.l .fo.h{height:84mm}body.l .fo.f{height:174mm}' +
    '.hd{padding:1.2mm 2.5mm;border-bottom:1.2px solid #000;display:flex;justify-content:space-between;gap:4mm;align-items:flex-start}.hd .prod{font-size:14px;font-weight:bold;line-height:1.2}.hd .prod i{font-style:normal;background:#000;color:#fff;padding:0 4px;margin-right:4px}.hd .tt{text-align:right;font-size:11px;white-space:nowrap}.hd .tt b{font-size:15px}' +
    '.ol{width:100%;border-collapse:collapse}.ol th{font-size:8px;letter-spacing:.05em;text-align:left;color:#333;font-weight:normal;padding:.6mm 2mm;border-bottom:1px solid #000;background:#f2f2f2}.ol td{padding:.3mm 2mm;border-bottom:1px solid #999;vertical-align:middle;font-size:10px}.ol .on{font-size:12px;font-weight:bold}.ol svg{display:block}.ol .r{text-align:right}.ol .sd{font-size:10px;font-weight:bold;text-align:right}' +
    '.mt{padding:1.2mm 2.5mm;font-size:9px;border-bottom:1.2px solid #000;line-height:1.3}' +
    '.ap{flex:1;width:100%;border-collapse:collapse;table-layout:fixed}.ap th{font-size:10px;text-align:left;background:#eee;border:1px solid #000;border-top:0;padding:.8mm 1.5mm}.ap td{border:1px solid #000}.ap th:first-child,.ap td:first-child{border-left:0}.ap th:last-child,.ap td:last-child{border-right:0}.ap tbody tr:last-child td{border-bottom:0}.ap th:nth-child(1){width:28mm}.ap th:nth-child(2){width:24mm}.ap th:nth-child(4){width:38mm}' +
    '.pf{border-top:1px solid #000;padding:.8mm 2.5mm;font-size:8px;color:#222}';

  let h = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>OPs para impressão</title><style>${css}</style><style id="pg"></style></head><body>`;
  h += `<div class="bar"><button onclick="window.print()">Imprimir</button> &nbsp; <label style="font-size:13px">Papel: <select onchange="document.getElementById('pg').textContent='@page{size:A4 '+(this.value==='l'?'landscape':'portrait')+';margin:8mm}';document.body.className=this.value" style="font-size:13px;padding:5px"><option value="p">Retrato</option><option value="l">Paisagem</option></select></label> &nbsp; ${ops.length} OP(s) em ${order.length}${quebra === 'procdia' ? ' grupo(s) (processo + dia de abertura)' : ' processo(s)'} · modelo simples (agrupado por item) · página nova por ${quebra === 'procdia' ? 'grupo' : 'processo'}${filtroTxt ? ` · ${esc(filtroTxt)}` : ''}</div>`;

  order.forEach((key) => {
    const g = G[key];
    const P = {};
    const po = [];
    g.a.forEach((op) => {
      const k = op.prod;
      if (!P[k]) {
        P[k] = [];
        po.push(k);
      }
      P[k].push(op);
    });
    po.sort((a, b) => +a - +b);
    h += `<section class="sec"><div class="ph"><img src="${LOGO_OP}" alt="Metalosa"><b>${esc(tituloGrupo(g))}</b><span>${g.a.length} OP(s) em ${po.length} item(ns) · emitido em ${esc(emitidoEm)} · Empresa: ${esc(empresaTxt)}${filtroTxt ? `<br>${esc(filtroTxt)}` : ''}</span></div>`;
    po.forEach((pr) => {
      const L = P[pr].slice().sort((a, b) => +a.op - +b.op);
      const un = L[0].un || '';
      const nome = L[0].prodNome || pr;
      let ts = 0;
      const MT = {};
      const MTinfo = {};
      const ol = L.map((op) => {
        ts += +op.saldo || 0;
        (op.mats || []).forEach((m) => {
          MT[m.mp] = (MT[m.mp] || 0) + (+m.q || 0);
          MTinfo[m.mp] = m;
        });
        return `<tr><td style="width:34mm">${c128svg(op.op, 6, 26)}</td><td class="on">${esc(op.op)}</td><td>${esc(dataCurta(op.inc))}</td><td>${esc(dataCurta(op.prev))}</td><td class="r">${fq(op.qp)}</td><td class="r">${fq(apontado(op))}</td><td class="sd">${fq(op.saldo)}</td></tr>`;
      }).join('');
      const mk = Object.keys(MT).sort((a, b) => +a - +b);
      const ml = mk.length
        ? `Materiais p/ o saldo total: ${mk
            .map((m) => `${esc(`${m} ${MTinfo[m].nome || m}`)} <b>${fq3(MT[m])} ${esc(MTinfo[m].un || '')}</b>`)
            .join(' · ')}`
        : '';
      const nr = L.length > 30 ? 0 : Math.max(12, 24 - L.length);
      let rows = '';
      for (let i = 0; i < nr; i++) rows += '<tr><td></td><td></td><td></td><td></td></tr>';
      h += `<div class="fo ${L.length > 30 ? '' : 'f'}"><div class="hd"><div class="prod"><i>${esc(pr)}</i>${esc(nome)}</div><div class="tt">${L.length} OP(s)<br>saldo total: <b>${fq(ts)} ${esc(un)}</b></div></div>` +
        `<table class="ol"><thead><tr><th>CÓDIGO DE BARRAS</th><th>OP</th><th>ABERTURA</th><th>PREVISÃO</th><th class="r">A PRODUZIR (${esc(un)})</th><th class="r">JÁ APONTADO</th><th class="r">SALDO</th></tr></thead><tbody>${ol}</tbody></table>` +
        (ml ? `<div class="mt">${ml}</div>` : '') +
        `<table class="ap"><thead><tr><th>Data</th><th>OP</th><th>Quantidade produzida</th><th>Operador</th></tr></thead><tbody>${rows}</tbody></table>` +
        `<div class="pf">PROCESSO: <b>${esc(`${g.c} · ${g.d}`)}</b> &nbsp;·&nbsp; ITEM ${esc(pr)}</div></div>`;
    });
    h += '</section>';
  });
  return `${h}</body></html>`;
}
