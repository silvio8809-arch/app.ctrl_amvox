/* OBZ 2027 no app (Silvio 21/12/2026: "crie as telas da MIX_LINHA e da curva no app e tudo mais que for preciso para que ele espelhe na íntegra
   a versão aprovada"). Carregado ANTES do orcamento.js; instalado pelo gancho `instalaOrcObz()` no fim do orcamento.js (usa TELAS, POS, MENU,
   ITENS, D, est… de lá).
   Blocos (orc_app_dados.py → blocos_obz): obz_mix (MIX_LINHA) · obz_curva (CURVA_RECEITA_MC) · obz_custo (CUSTO_PLANO_PD) · obz_resp (RESPOSTAS_TCP).
   Cada bloco = espelho da aba, na ordem da aba: {titulo, nota, secoes:[{titulo, notas, cab0, cab, rows:[{c:[[valor, tipo]|null], b, y, g}]}]}.
   tipo: p = % (1 casa) · p2 = % (2 casas) · n = R$ · n2 = 2 casas · x = fator (4 casas) · d = 1 casa (p.p.) · g = geral (inteiro) · t = texto.
   Também aqui: a JANELA-BASE jul–out/26 (bloco jb de cada linha) nas telas DRE 2027 e DRE TCP.
   Tudo SOMENTE LEITURA: os números são os do PT aprovado da versão; parâmetros mudam numa nova geração do PT. */

const OBZ_LINHAS = ['ÁUDIO', 'LAR', 'CLIMA'];
const OBZ_COR = { 'ÁUDIO': '#C8102E', 'LAR': '#1F6FEB', 'CLIMA': '#1A7F4B', 'TOTAL': '#16202E' };

function obzCel(c, o = {}) {
  if (!c) return o.th ? '<th></th>' : '<td></td>';
  const [v, t] = c;
  if (t === 't') {
    const longo = String(v).length > 60;
    return `<td class="${longo ? 'w' : 'nw'}">${esc(v).replace(/\n/g, '<br>')}</td>`;
  }
  let s;
  if (t === 'p' || t === 'p2') s = pc(v, t === 'p2' ? 2 : 1);
  else if (t === 'n') s = fmt(v);
  else if (t === 'g') s = Number.isInteger(v) ? String(v) : v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
  else { const d = t === 'x' ? 4 : t === 'd' ? 1 : 2;
         s = (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  return `<td class="n" title="${t === 'n' ? rs(v) : ''}">${s}</td>`;
}
function obzTabela(sec, o = {}) {
  const nc = Math.max(sec.cab ? sec.cab.length : 0, ...sec.rows.map(r => r.c.length));
  let cab0 = '';
  if (sec.cab0) {
    const c0 = sec.cab0.concat(Array(Math.max(0, nc - sec.cab0.length)).fill(''));
    let i = 0; const ths = [];
    while (i < nc) { let j = i + 1; while (j < nc && !c0[j]) j++; ths.push(`<th colspan="${j - i}" style="text-align:center">${esc(c0[i] || '')}</th>`); i = j; }
    cab0 = `<tr>${ths.join('')}</tr>`;
  }
  const cab = sec.cab ? `<tr ${sec.cab0 ? 'class="g2"' : ''}>${sec.cab.concat(Array(Math.max(0, nc - sec.cab.length)).fill('')).map((h, i) =>
    `<th class="${i ? 'n' : 'fx'}">${esc(h || '')}</th>`).join('')}</tr>` : '';
  const filtro = o.filtro || (() => true);
  const corpo = sec.rows.filter(filtro).map(r => {
    const cls = r.g ? 's' : (r.b && !sec.cab ? 'l' : '');
    const cel = r.c.concat(Array(Math.max(0, nc - r.c.length)).fill(null)).map((c, i) => {
      let h = obzCel(c);
      if (i === 0) h = h.replace('<td class="', '<td class="fx ').replace('<td>', '<td class="fx">');
      if (r.y && i > 0 && c && c[1] !== 't') h = h.replace('<td class="', '<td class="ed ');
      if (i === 0 && r.b) h = h.replace(/^<td([^>]*)>/, '<td$1><b>').replace(/<\/td>$/, '</b></td>');
      return h;
    }).join('');
    return `<tr class="${cls}">${cel}</tr>`;
  }).join('');
  return `<div class="tw solta"><table class="t obz">${cab0 || cab ? `<thead>${cab0}${cab}</thead>` : ''}<tbody>${corpo}</tbody></table></div>`;
}
function obzSecao(sec, tituloPadrao = '', o = {}) {
  const t = sec.titulo || tituloPadrao;
  return `<div class="card">${t ? `<h3>${esc(t)}</h3>` : ''}${sec.notas.length ? `<div class="csub">${sec.notas.map(esc).join('<br>')}</div>` : ''}${obzTabela(sec, o)}</div>`;
}
const obzSec = (b, ini) => (b.secoes || []).find(s => (s.titulo || '').toUpperCase().startsWith(ini.toUpperCase()));
const obzRow = (sec, rot) => sec && sec.rows.find(r => r.c[0] && String(r.c[0][0]).toUpperCase().startsWith(rot.toUpperCase()));
const obzV = (r, i) => r && r.c[i] ? r.c[i][0] : null;
function obzSemDados(t) {
  return `${cabecalho(t, '')}<div class="aviso">Esta versão não tem as abas do OBZ (PT anterior ao V47). Abra a versão <b>V2</b> ou carregue um PT V47+.</div>`;
}
const obzFonte = () => `<div class="info">Espelho da aba do PT aprovado da versão (${esc((D.meta && D.meta.arquivo) || '')}). <b>Somente leitura</b>: os parâmetros (amarelo) e a participação por linha mudam numa nova geração do PT, por ordem do Silvio.</div>`;

/* gráfico de linhas em % (MC % s/ RL por linha e mês) */
function obzGrafPct(series, rot, { w = 640, h = 220 } = {}) {
  const padL = 44, padB = 24, padT = 12, iw = w - padL - 12, ih = h - padB - padT, n = rot.length;
  const all = series.flatMap(s => s.v).filter(v => v != null);
  let mx = Math.max(...all, 0), mn = Math.min(...all, 0); if (mx === mn) mx = mn + 0.1;
  const rg = (mx - mn) * 1.1, y = v => padT + ih * (1 - (v - mn) / rg), x = i => padL + (n > 1 ? iw / (n - 1) * i : iw / 2);
  let g = '';
  for (let i = 0; i <= 4; i++) { const gv = mn + rg / 4 * i; g += `<line x1="${padL}" y1="${y(gv)}" x2="${w - 8}" y2="${y(gv)}" stroke="#EEF1F5"/><text x="${padL - 6}" y="${y(gv) + 3}" text-anchor="end" font-size="9.5" fill="#8A93A0">${pc(gv, 0)}</text>`; }
  rot.forEach((r, i) => g += `<text x="${x(i)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#5B6472">${esc(r)}</text>`);
  series.forEach(s => { const pts = s.v.map((v, i) => v == null ? null : `${x(i)},${y(v)}`).filter(Boolean).join(' ');
    g += `<polyline points="${pts}" fill="none" stroke="${s.cor}" stroke-width="${s.t === 'TOTAL' ? 2.6 : 2}" ${s.tr ? 'stroke-dasharray="5 4"' : ''}/>` +
      s.v.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="2.6" fill="${s.cor}"><title>${esc(s.t)} · ${esc(rot[i])}: ${pc(v)}</title></circle>`).join(''); });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img">${g}</svg>`;
}
/* barras empilhadas (faturamento bruto por linha e mês) */
function obzGrafPilha(series, rot, { w = 640, h = 220 } = {}) {
  const padL = 46, padB = 24, padT = 10, iw = w - padL - 10, ih = h - padB - padT, n = rot.length;
  const tot = rot.map((_, i) => series.reduce((a, s) => a + Math.max(0, s.v[i] || 0), 0));
  const mx = Math.max(...tot, 1) * 1.08, y = v => padT + ih * (1 - v / mx), slot = iw / n, bw = Math.min(26, slot * .6);
  let g = '';
  for (let i = 0; i <= 4; i++) { const gv = mx / 4 * i; g += `<line x1="${padL}" y1="${y(gv)}" x2="${w - 8}" y2="${y(gv)}" stroke="#EEF1F5"/><text x="${padL - 6}" y="${y(gv) + 3}" text-anchor="end" font-size="9.5" fill="#8A93A0">${fmt(gv, { uni: 'mi', dec: 1 })}</text>`; }
  rot.forEach((r, i) => { const cx = padL + slot * i + slot / 2; let base = 0;
    series.forEach(s => { const v = Math.max(0, s.v[i] || 0); if (!v) return;
      g += `<rect x="${cx - bw / 2}" y="${y(base + v)}" width="${bw}" height="${Math.max(0.5, y(base) - y(base + v))}" fill="${s.cor}"><title>${esc(s.t)} · ${esc(r)}: ${rs(v)}</title></rect>`; base += v; });
    g += `<text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#5B6472">${esc(r)}</text>`; });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img">${g}</svg>`;
}
const obzLegenda = nomes => `<div class="legend">${nomes.map(t => `<i><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${OBZ_COR[t] || '#8A93A0'}"></span>${esc(t)}</i>`).join('')}</div>`;

/* ---------------------------------------------------------------- MIX DE LINHAS E DRE POR LINHA */
function telaObzMix() {
  const B = D.obz_mix; if (!B) return obzSemDados('Mix de linhas e DRE por linha');
  const par = B.secoes[0], dreL = obzSec(B, 'DRE 2027 POR LINHA'), des = obzSec(B, 'DESAFIO');
  const mc = obzRow(dreL, 'MC %'), mcR = obzRow(dreL, '(=) MARGEM'), rl = obzRow(dreL, '(=) Receita');
  const cab = dreL ? dreL.cab : [];
  const col = nome => cab.findIndex(h => (h || '').toUpperCase() === nome);
  const alvo = obzV(obzRow(des, 'MC % alvo'), 1), gapR = obzV(obzRow(des, 'Gap em R$'), 1), gapP = obzV(obzRow(des, 'Gap em p.p.'), 1);
  const part = B.secoes[1], pRow = nome => obzRow(part, nome), iJ = part && part.cab ? part.cab.findIndex(h => /% DO FATURAMENTO BRUTO 2027/.test(h || '')) : -1;
  const kpi = (nome, k) => { const i = col(nome); return `<div class="kpi ${k}"><div class="lab">MC % s/ RL — ${esc(nome)}</div><div class="val">${pc(obzV(mc, i))}</div>
    <div class="meta">MC ${fmt(obzV(mcR, i))} · RL ${fmt(obzV(rl, i))}${iJ >= 0 && pRow(nome) ? ` · ${pc(obzV(pRow(nome), iJ))} do fat. bruto` : ''}</div></div>`; };
  const params = par && !par.cab ? `<div class="card"><h3>${esc(par.titulo || 'Parâmetros')}</h3>
     <div class="tw solta"><table class="t"><thead><tr><th class="fx">Parâmetro</th><th class="n">Valor</th><th>Nota</th></tr></thead><tbody>
     ${par.rows.map(r => `<tr><td class="fx w"><b>${esc(obzV(r, 0))}</b></td>${obzCel(r.c[1]).replace('<td class="', '<td class="ed ')}<td class="w">${esc(obzV(r, 3) || obzV(r, 2) || '')}</td></tr>`).join('')}
     </tbody></table></div></div>` : '';
  const resto = B.secoes.slice(par && !par.cab ? 1 : 0).map((s, i) => obzSecao(s, i === 0 ? 'PARTICIPAÇÃO POR LINHA E FATURAMENTO BRUTO 2027' : '')).join('');
  return `${cabecalho('Mix de linhas e DRE por linha', esc(B.nota))}
  ${obzFonte()}
  <div class="kpis">${kpi('ÁUDIO', '')}${kpi('LAR', 'k2')}${kpi('CLIMA', 'k4')}${kpi('TOTAL', 'k5')}
    <div class="kpi k3"><div class="lab">Desafio da MC (referência)</div><div class="val">${pc(alvo)}</div><div class="meta">alvo s/ RL · gap ${gapP != null ? gapP.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' p.p.' : '—'} · ${fmt(gapR)} de MC</div></div></div>
  ${params}${resto}`;
}

/* ---------------------------------------------------------------- CURVA DE RECEITA E MC POR LINHA */
function telaObzCurva() {
  const B = D.obz_curva; if (!B) return obzSemDados('Curva de receita e MC por linha');
  const fat = obzSec(B, 'FATURAMENTO BRUTO'), mcp = obzSec(B, 'MC %'), mc = obzSec(B, 'MARGEM DE CONTRIBUI');
  const rot = fat && fat.cab ? fat.cab.slice(1, 13) : MESES.map(m => m + '/27');
  const serie = (sec, nome) => { const r = obzRow(sec, nome); return r ? r.c.slice(1, 13).map(c => c ? c[0] : null) : Array(12).fill(null); };
  const linhasPct = OBZ_LINHAS.concat('TOTAL').map(t => ({ t, cor: OBZ_COR[t], v: serie(mcp, t), tr: t !== 'TOTAL' && serie(mcp, t).every(v => v == null) }));
  const anoMc = obzRow(mcp, 'TOTAL'), anoI = mcp && mcp.cab ? mcp.cab.findIndex(h => /^ANO/.test(h || '')) : -1;
  const fatTot = serie(fat, 'TOTAL'), mcTot = serie(mc, 'TOTAL');
  return `${cabecalho('Curva de receita e MC por linha — 2027', esc(B.nota))}
  ${obzFonte()}
  <div class="card"><h3>Faturamento bruto 2027 por linha <small>${uniTxt()} · mês a mês</small></h3>${obzLegenda(OBZ_LINHAS)}
     ${obzGrafPilha(OBZ_LINHAS.map(t => ({ t, cor: OBZ_COR[t], v: serie(fat, t) })), rot.map(r => r.slice(0, 3)), { h: 230 })}
     <div class="csub">Total do ano ${fmt(obzV(obzRow(fat, 'TOTAL'), 13))} · MC do ano ${fmt(obzV(obzRow(mc, 'TOTAL'), 13))}</div></div>
  <div class="card"><h3>MC % s/ receita líquida por linha <small>padrão TCP · ano ${anoI >= 0 ? pc(obzV(anoMc, anoI)) : '—'}</small></h3>${obzLegenda(OBZ_LINHAS.concat('TOTAL'))}
     ${obzGrafPct(linhasPct.filter(s => !s.tr), rot.map(r => r.slice(0, 3)), { h: 230 })}</div>
  <div class="card"><h3>Faturamento bruto × margem de contribuição — total <small>barras = faturamento · linha azul = MC (R$)</small></h3>
   ${grafBarras(fatTot.map(v => v || 0), { linha: mcTot.map(v => v || 0), rot: rot.map(r => r.slice(0, 3)) })}</div>
  ${B.secoes.map(s => obzSecao(s)).join('')}`;
}

/* ---------------------------------------------------------------- CUSTO DOS SKUs DO PLANO DO P&D */
function telaObzCusto() {
  const B = D.obz_custo; if (!B) return obzSemDados('Custo do plano do P&D por SKU');
  const sec = B.secoes.find(s => s.cab) || B.secoes[0], cab = sec.cab || [];
  const ix = re => cab.findIndex(h => re.test(h || ''));
  const iL = ix(/^LINHA$/), iM = ix(/^CMV 2027$/), iN = ix(/^FATURAMENTO BRUTO 2027/), iR = ix(/^REGRA DO CUSTO/), iC = ix(/^VENDA PLANEJADA/);
  const tot = obzRow(sec, 'TOTAL'), fil = est.f.obzLinha || null;
  const dados = sec.rows.filter(r => r !== tot);
  const porL = OBZ_LINHAS.map(l => { const rr = dados.filter(r => obzV(r, iL) === l);
    const cmv = soma(rr, r => obzV(r, iM) || 0), fb = soma(rr, r => obzV(r, iN) || 0), vd = soma(rr, r => obzV(r, iC) || 0);
    return { l, n: rr.length, cmv, fb, vd }; });
  const regras = {}; dados.forEach(r => { const k = String(obzV(r, iR) || '—').replace(/\s*\(.*$/, '').replace(/ —.*$/, '').trim(); regras[k] = (regras[k] || 0) + 1; });
  const filtro = r => r === tot ? !fil : (!fil || obzV(r, iL) === fil);
  return `${cabecalho('Custo do plano de venda do P&D por SKU', esc(B.nota), chips('obzLinha', OBZ_LINHAS, fil))}
  ${obzFonte()}
  ${sec.notas.length ? `<div class="aviso">${sec.notas.map(esc).join('<br>')}</div>` : ''}
  <div class="kpis">${porL.map((x, i) => `<div class="kpi ${['', 'k2', 'k4'][i]}"><div class="lab">${esc(x.l)} · ${x.n} SKUs</div><div class="val">${pc(div(x.cmv, x.fb))}</div>
     <div class="meta">CMV ${fmt(x.cmv)} ÷ fat. bruto ${fmt(x.fb)} · venda do plano ${fmt(x.vd)}</div></div>`).join('')}
   <div class="kpi k5"><div class="lab">Total do plano</div><div class="val">${pc(div(obzV(tot, iM), obzV(tot, iN)))}</div><div class="meta">CMV ${fmt(obzV(tot, iM))} ÷ fat. bruto ${fmt(obzV(tot, iN))}</div></div></div>
  <div class="legend">${Object.entries(regras).map(([k, n]) => `<i><span class="tag">${n}</span>${esc(k)}</i>`).join('')}</div>
  <div class="card"><h3>SKUs do plano ${fil ? `<small>linha ${esc(fil)}</small>` : ''}</h3>${obzTabela(sec, { filtro })}</div>`;
}

/* ---------------------------------------------------------------- RESPOSTAS À TCP (só Controladoria) */
function telaObzResp() {
  const B = D.obz_resp; if (!B) return obzSemDados('Respostas aos comentários da TCP');
  return `${cabecalho('Respostas aos comentários da TCP', esc(B.nota))}
  <div class="aviso">Só na versão da Controladoria (Silvio 21/12/2026): <b>não vai na versão TCP nem por THOR</b>.</div>
  ${B.secoes.map(s => obzSecao(s)).join('')}`;
}

/* ---------------------------------------------------------------- JANELA-BASE jul–out/26 nas DREs */
const OBZ_JB = ['jul/26', 'ago/26', 'set/26', 'out/26'];
function dreJanelaHtml() {
  const L = D.dre.linhas, rl = L.find(l => l.l === '(=) Receita Líquida') || {}, rj = rl.jb || [], r27 = (rl.orc || 0) / 12;
  const corpo = L.map(l => {
    const p = l.t === 'p', jb = l.jb || [], m27 = p ? l.orc : (l.orc || 0) / 12;
    const v = x => p ? `<td class="n">${pc(x)}</td>` : tdN(x);
    const dm = p ? null : m27 - (jb[4] || 0);
    return `<tr class="${l.t}"><td class="fx"><div class="lbl">${esc(l.l)}</div></td>${OBZ_JB.map((_, i) => v(jb[i])).join('')}${v(jb[4])}${p ? '<td></td>' : tdP(div(jb[4], rj[4]))}
      ${v(m27)}${p ? '<td></td>' : tdP(div(m27, r27))}${p ? '<td></td><td></td>' : `<td class="n ${cd(dm)}">${fmt(dm, { sinal: true })}</td><td class="n ${cd(dm)}">${pc(div(dm, Math.abs(jb[4] || 0)))}</td>`}</tr>`;
  }).join('');
  const cab = `<th class="fx">Linha</th>${OBZ_JB.map(x => `<th class="n">${x}</th>`).join('')}<th class="n">Média mensal jul–out/26</th><th class="n">% RL</th><th class="n">Média mensal 2027</th><th class="n">% RL</th><th class="n">Δ R$ (mês)</th><th class="n">Δ %</th>`;
  return { cab, corpo };
}
function tcpJanelaHtml() {
  const L = D.dre_tcp.linhas;
  const corpo = L.map(l => {
    if (l.t === 'h') return `<tr class="h"><td class="fx"><div class="lbl">${esc(l.l)}</div></td><td colspan="8"></td></tr>`;
    if (l.t === 'c') return `<tr class="c"><td class="fx"><div class="lbl">${esc(l.l)}</div></td><td colspan="8"></td></tr>`;   // mantém o nº de linhas (agrupamento por +)
    const p = l.t === 'p', jb = l.jb || [], m27 = p ? l.tot : (l.tot || 0) / 12, v = x => p ? `<td class="n">${pc(x)}</td>` : tdN(x);
    const dm = p ? null : m27 - (jb[4] || 0);
    return `<tr class="${l.t}"><td class="fx"><div class="lbl">${esc(l.l)}</div></td>${OBZ_JB.map((_, i) => v(jb[i])).join('')}${v(jb[4])}${v(m27)}${p ? '<td></td>' : `<td class="n ${cd(dm)}">${fmt(dm, { sinal: true })}</td>`}</tr>`;
  }).join('');
  return `<div class="tw"><table class="t dre obzjb"><thead><tr><th class="fx">Linha</th>${OBZ_JB.map(x => `<th class="n">${x}</th>`).join('')}<th class="n">Média mensal jul–out/26</th><th class="n">Média mensal 2027</th><th class="n">Δ R$ (mês)</th></tr></thead><tbody>${corpo}</tbody></table></div>`;
}

function instalaOrcObz() {
  const g = MENU.find(x => x.g === 'dem');
  const novos = [{ id: 'obz_mix', t: 'Mix e DRE por linha', ico: '◩', r: CT_CEO_DIR }, { id: 'obz_curva', t: 'Curva receita × MC', ico: '◠', r: CT_CEO_DIR },
                 { id: 'obz_custo', t: 'Custo do plano P&D (SKUs)', ico: '▣', r: CT_CEO_DIR }, { id: 'obz_resp', t: 'Respostas à TCP', ico: '✉', r: CT }];
  if (g) novos.forEach(it => { if (!g.itens.find(x => x.id === it.id)) g.itens.push(it); ITENS[it.id] = { ...it, g: g.g, gt: g.t }; });
  TELAS.obz_mix = telaObzMix; TELAS.obz_curva = telaObzCurva; TELAS.obz_custo = telaObzCusto; TELAS.obz_resp = telaObzResp;
  POS.obz_custo = () => ligaChips('obzLinha');

  /* DRE 2027: 3º modo "Janela-base jul–out/26" (as linhas são as mesmas, na mesma ordem → o agrupamento por + continua valendo) */
  const tdre = TELAS.dre;
  TELAS.dre = () => {
    const temJb = D.dre.linhas.some(l => l.jb), modo = est.f.dreModo;
    if (modo !== 'janela' || !temJb) { if (modo === 'janela') est.f.dreModo = 'anual';
      return tdre().replace(/(<div class="chips" data-chips="dreModo">[\s\S]*?)(<\/div>)/, temJb ? `$1<button class="chip" data-v="janela">Janela-base jul–out/26</button>$2` : '$1$2'); }
    est.f.dreModo = 'anual'; let h = tdre(); est.f.dreModo = 'janela';
    const { cab, corpo } = dreJanelaHtml();
    h = h.replace(/(<div class="chips" data-chips="dreModo">[\s\S]*?)(<\/div>)/, `$1<button class="chip on" data-v="janela">Janela-base jul–out/26</button>$2`)
         .replace(/<button class="chip on" data-v="anual">/, '<button class="chip" data-v="anual">')
         .replace(/<thead><tr>[\s\S]*?<\/tr><\/thead><tbody>[\s\S]*?<\/tbody>/, `<thead><tr>${cab}</tr></thead><tbody>${corpo}</tbody>`)
         .replace(/<i><b>Base 2026<\/b>[^<]*<\/i>/, '<i><b>Janela-base</b> = realizado jul–out/26 mês a mês e média mensal (regra do orçamento) × média mensal do orçado 2027</i>');
    return h;
  };
  /* DRE TCP: chave "Ano 2027" × "Janela-base jul–out/26" */
  const ttcp = TELAS.dre_tcp, ptcp = POS.dre_tcp;
  TELAS.dre_tcp = () => {
    const temJb = D.dre_tcp.linhas.some(l => l.jb), modo = temJb && est.f.tcpModo === 'janela' ? 'janela' : 'ano';
    const ch = temJb ? chips('tcpModo', [{ v: 'ano', t: 'Ano 2027 mês a mês' }, { v: 'janela', t: 'Janela-base jul–out/26' }], modo) : '';
    let h = ttcp();
    if (ch) h = h.replace(/(<div class="head-row">[\s\S]*?<\/div>)(<\/div>)/, `$1${ch}$2`);
    if (modo === 'janela') h = h.replace(/<div class="tw"><table class="t dre">[\s\S]*?<\/table><\/div>/, tcpJanelaHtml());
    return h;
  };
  POS.dre_tcp = () => { if (ptcp) ptcp(); ligaChips('tcpModo'); };
  /* POS.dre não muda: liga os chips (inclusive o novo), as decisões, os rótulos e o agrupamento por + */
}
