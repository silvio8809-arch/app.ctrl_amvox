/* Motor do Simulador de PREÇO LÍQUIDO (E1, aprovada pelo Silvio em 18/12/2026).
   Mesmas regras do App Reforma (~/Documents/AMVOX_RT/scripts/simula_cenarios.py, transforma(), hipótese H2) — só fórmulas,
   NENHUM dado: as taxas do ano, o IPI por NCM e as cargas por SKU chegam do banco (app_bloco preco_liquido) depois do login.
   Prova: 30 casos item a item contra o App Reforma (prova_pl.py) — mudou uma fórmula aqui, rodar a prova de novo.

   Convenções (por unidade de mercadoria):
     merc = valor da mercadoria na nota (preço sem IPI/ST/CBS/IBS; ICMS e, até 2026, PIS/COFINS por dentro) = PREÇO LÍQUIDO (a)
     r    = ICMS destacado / merc            ref = ICMS efetivo depois do estorno PROBAHIA / merc (PA = 0; ME/PR = 3,5% ou 1%)
     p    = PIS+COFINS / merc (2026)        q   = base do IPI / merc (1 na venda normal)
     st   = ICMS-ST / merc (UF de destino)  dif = DIFAL+FCP destino / merc (não contribuinte; zero na E1)
   H2: a AMVOX mantém o mesmo valor líquido de tributos → k = (1 − ref − p) / (1 − ref·f − p_ano); merc_ano = merc_2026 × k. */
(function (G) {
  'use strict';
  const PERFIS = {
    REG: { nome: 'Revenda — regime regular (fora da BA)', credICMS: true,  credPC: true,  credCBS: true,  grupo: 'fo' },
    BA:  { nome: 'Revenda — regime regular na BA',         credICMS: false, credPC: true,  credCBS: true,  grupo: 'ba' },
    SN:  { nome: 'Revenda — Simples Nacional',             credICMS: false, credPC: false, credCBS: false, grupo: 'fo' }
  };

  /* taxas do ano (D.anos vem do parametros_tributarios.csv) */
  function taxas(D, ano) {
    const a = D.anos[String(ano)];
    if (!a) throw new Error('ano sem parâmetros: ' + ano);
    return { ano: +ano, f: a.f, pc: (a.pis + a.cof) / 100, cbs: a.cbs / 100, ibs: a.ibs / 100 };
  }

  /* IPI do SKU no ano: 2026 = alíquota observada nas notas; 2027+ = IPI_REFORMA por NCM (NCM fora da tabela = DEMAIS) */
  function ipiAno(D, sku, ano) {
    if (+ano <= 2026) return { a: sku.ipi || 0, st: 'OBSERVADO', obs: 'alíquota média das notas de 12 meses' };
    const t = (sku.ncm && D.ipi27[sku.ncm]) || D.ipi27.DEMAIS;
    if (!t) return { a: 0, st: 'SEM_PARAMETRO', obs: '' };
    return { a: t[0] / 100, st: t[1], obs: t[2], verificarEx: /VERIFICAR EX/i.test(t[2] || ''), demais: !(sku.ncm && D.ipi27[sku.ncm]) };
  }

  /* razões do SKU no perfil (carga por SKU das vendas de 12 meses; sem venda → padrão pelo tipo) */
  function razoes(D, sku, perfil, uf) {
    const g = PERFIS[perfil].grupo, v = sku[g];
    let r, ref, al;
    if (v) { r = v[0]; ref = v[1]; al = v[2]; }
    else if (g === 'ba') { r = 0.205; al = 20.5; ref = sku.t === 'PA' ? 0 : 0.035; }
    else { r = 0.12; al = 12; ref = sku.t === 'PA' ? 0 : 0.035; }
    const st = (g === 'fo' && uf && D.st[sku.c] && D.st[sku.c][uf]) || 0;
    return { r, ref, al, st, dif: 0, q: 1, padrao: !v };
  }

  /* tributos de UMA unidade com mercadoria = merc no ano (núcleo — é o que a prova confere) */
  function nota(merc, z, T, aIPI, temIPI) {
    const ate26 = T.ano <= 2026, f = ate26 ? 1 : T.f;
    const icms = merc * z.r * f, icmsEf = merc * z.ref * f, st = merc * z.st * f, difal = merc * z.dif * f;
    const pc = ate26 ? merc * (z.p != null ? z.p : T.pc * (1 - z.r)) : 0;
    const ipi = temIPI ? merc * z.q * aIPI : 0;
    const base = merc - (T.ano <= 2032 ? icms + difal : 0);     // LC 214 art. 12 § 2º V: sem ICMS (e DIFAL/FCP) até 2032
    const cbs = base * T.cbs, ibs = base * T.ibs;
    const nf = merc + ipi + st + cbs + ibs;                       // DIFAL é pago pela AMVOX à parte (não soma na nota)
    return { merc, icms, icmsEf, pc, ipi, st, difal, base, cbs, ibs, nf,
             amvox: merc - icmsEf - pc - difal,                  // fica com a AMVOX depois dos tributos (ICMS estornado fica)
             semTrib: merc - icms - pc };                         // definição (b): sem nenhum tributo
  }

  /* fator H2 de 2026 → ano (mesma fórmula do simula_cenarios.py) */
  function fatorK(z, T26, T) {
    if (T.ano <= 2026) return 1;
    const p26 = z.p != null ? z.p : T26.pc * (1 - z.r), pAno = 0, f = T.f;
    const den = 1 - z.ref * f - pAno;
    return den > 0 ? (1 - z.ref - p26) / den : 1;
  }

  /* custo do cliente depois dos créditos, pelo perfil */
  function custoCliente(n, perfil) {
    const P = PERFIS[perfil];
    return n.nf - (P.credICMS ? n.icms : 0) - (P.credPC ? n.pc : 0) - (P.credCBS ? n.cbs + n.ibs : 0);
  }

  /* simulação completa de um SKU: preço 2026 (merc26) → mesma venda no ano, pela H2 */
  function simula(D, sku, o) {
    const T26 = taxas(D, 2026), T = taxas(D, o.ano), z = razoes(D, sku, o.perfil, o.uf);
    const i26 = ipiAno(D, sku, 2026), iA = ipiAno(D, sku, o.ano);
    const temIPI = (sku.ipi || 0) > 0;
    const k = fatorK(z, T26, T);
    const n26 = nota(o.merc26, z, T26, i26.a, temIPI);
    const nA = nota(o.merc26 * k, z, T, iA.a, temIPI);
    n26.cli = custoCliente(n26, o.perfil); nA.cli = custoCliente(nA, o.perfil);
    return { k, z, T26, T, i26, iA, temIPI, n26, nA, errado: o.merc26 * (1 - T26.pc) };
  }

  /* contraproposta: o cliente pede X na definição (a), (b) ou (c) no ano → preço 2026 equivalente */
  function deMercAno(D, sku, o, pedido, defin, verbas) {
    const T26 = taxas(D, 2026), T = taxas(D, o.ano), z = razoes(D, sku, o.perfil, o.uf);
    let mercA = pedido;
    const ate26 = T.ano <= 2026, f = ate26 ? 1 : T.f;
    if (defin === 'b') mercA = pedido / (1 - z.r * f - (ate26 ? (z.p != null ? z.p : T26.pc * (1 - z.r)) : 0));
    if (defin === 'c') mercA = pedido / (1 - (verbas || 0));
    const k = fatorK(z, T26, T);
    return { mercA, merc26: mercA / k, k };
  }

  /* margem de contribuição (só ADM/GERENTE — mesma regra de visão do app de Tabelas).
     RL = merc − ICMS efetivo − PIS/COFINS − DIFAL; comissão+devolução 6% sobre o valor com IPI (regra do app de Tabelas);
     royalty R10 3% sobre a mercadoria; VPC e frete em % da mercadoria; custo dep-40 × 1,01. */
  function margem(n, sku, x) {
    if (sku.cu == null) return null;
    const rl = n.amvox, com = (x.comdev == null ? 0.06 : x.comdev) * (n.merc + n.ipi), roy = (sku.r10 ? 0.03 : 0) * n.merc;
    const vpc = (x.vpc || 0) * n.merc, fre = (x.frete || 0) * n.merc, cus = sku.cu * 1.01;
    const mc = rl - com - roy - vpc - fre - cus;
    return { rl, com, roy, vpc, fre, cus, mc, mcp: rl ? mc / rl : 0 };
  }

  /* preço (mercadoria do ano) que dá a MC% alvo — inverso de margem() */
  function precoDaMargem(D, sku, o, alvo, x) {
    if (sku.cu == null) return null;
    const T = taxas(D, o.ano), z = razoes(D, sku, o.perfil, o.uf), iA = ipiAno(D, sku, o.ano);
    const n1 = nota(1, z, T, iA.a, (sku.ipi || 0) > 0);
    const rlf = n1.amvox, custoPct = (x.comdev == null ? 0.06 : x.comdev) * (1 + n1.ipi) + (sku.r10 ? 0.03 : 0) + (x.vpc || 0) + (x.frete || 0);
    const den = rlf * (1 - alvo) - custoPct;
    return den > 0 ? sku.cu * 1.01 / den : null;
  }

  /* MC pela régua única do app de Tabelas (venda Brasil, 2026): RL = P × (1 − 15% × (1 + IPI)) — só referência */
  function margemRegua(sku, preco) {
    if (sku.cu == null) return null;
    const ipi = sku.ipi || 0, rl = preco * (1 - 0.15 * (1 + ipi));
    const mc = rl - 0.06 * preco * (1 + ipi) - (sku.r10 ? 0.03 : 0) * preco - sku.cu * 1.01;
    return { rl, mc, mcp: mc / rl };
  }

  G.PLM = { PERFIS, taxas, ipiAno, razoes, nota, fatorK, custoCliente, simula, deMercAno, margem, precoDaMargem, margemRegua };
})(typeof window !== 'undefined' ? window : this);
