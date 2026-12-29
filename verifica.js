/* Verifica 1.1.0 (29/12/2026): razão incompleto (turnos que ainda não estão nele) não vira diferença.
 * Verifica 1.0.0 (28/12/2026): aponta os caixas e lançamentos que precisam de conferência.
 * Compara app × razão do posto e app × fita do operador (PDV Fechamento). Só lê: não altera nenhum lançamento.
 * efeito = quanto o app está acima (+) ou abaixo (−) do razão por causa daquele item. */
(function () {
  const r2 = x => Math.round((+x || 0) * 100) / 100, zero = x => Math.abs(+x || 0) < 0.005, ig = (a, b) => zero((+a || 0) - (+b || 0));
  const fN = v => (+v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const NORM = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().split(/\s+/);
  const K = ['sangria', 'informado', 'suprimento'], NOME = { sangria: 'Sangria', informado: 'Valor informado', suprimento: 'Suprimento' };
  const mov = m => r2((+m.sangria || 0) + (+m.informado || 0) - (+m.suprimento || 0)), temV = m => K.some(k => !zero(m[k]));
  const somaD = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

  /** Conjunto de índices de L (até 12) cuja soma é o alvo, ou null. */
  function combina(L, alvo) {
    const n = Math.min(L.length, 12); let melhor = null;
    for (let b = 1; b < 1 << n; b++) { let s = 0, q = 0; for (let i = 0; i < n; i++) if (b >> i & 1) { s += L[i].v; q++; } if (ig(s, alvo) && (!melhor || q < melhor.length)) { melhor = []; for (let i = 0; i < n; i++) if (b >> i & 1) melhor.push(L[i]); } }
    return melhor;
  }
  const tira = (L, u) => u.forEach(x => L.splice(L.indexOf(x), 1));

  /** Liga cada caixa do razão a um do app: pelo código; sem código igual, por dois valores iguais. */
  function pares(rz, app) {
    const livre = app.slice(), P = [], resto = [];
    rz.forEach(c => { const i = c.cod ? livre.findIndex(m => m.cod && +m.cod === +c.cod) : -1; if (i >= 0) P.push([c, livre.splice(i, 1)[0]]); else resto.push(c); });
    resto.forEach(c => { let b = -1, bn = 1; livre.forEach((m, i) => { const n = K.filter(k => !zero(c[k]) && ig(c[k], m[k])).length; if (n > bn) { bn = n; b = i; } });
      if (b < 0 && !c.cod) b = livre.findIndex(m => K.some(k => !zero(c[k]) && ig(c[k], m[k])));   // no razão, caixa sem sangria vem sem código
      if (b >= 0) P.push([c, livre.splice(b, 1)[0], !!c.cod]); else P.push([c, null]); });
    livre.forEach(m => { if (temV(m)) P.push([null, m]); }); return P;
  }

  function doCaixa(d, c, m, outroCod) {
    const base = { data: d, mov: m ? m.id : null, cod: (m || c).cod, nome: m ? m.nome : '', orig: 'razao' };
    if (!m) return { ...base, nivel: 'alto', efeito: r2(-mov(c)), titulo: 'Caixa do razão não lançado no app', det: K.filter(k => !zero(c[k])).map(k => `${NOME[k]} ${fN(c[k])}`), dica: 'Lance o print desse caixa. Se ele já está no app com outro código, corrija o código.' };
    if (!c) return { ...base, nivel: 'alto', efeito: mov(m), titulo: 'Caixa do app que não está no razão', det: K.filter(k => !zero(m[k])).map(k => `${NOME[k]} ${fN(m[k])}`), dica: 'Os outros caixas do dia já estão no razão. Veja no B2Click se esse caixa foi liberado e se o código é o mesmo.' };
    const dif = K.filter(k => !ig(m[k], c[k])), ef = r2(mov(m) - mov(c));
    if (!dif.length) return outroCod ? { ...base, nivel: 'medio', efeito: 0, titulo: `Código diferente: app ${m.cod || 'sem código'}, razão ${c.cod}`, det: [], dica: 'Os valores batem. Corrija só o código no app.' } : null;
    const det = dif.map(k => `${NOME[k]}: app ${fN(m[k])} · razão ${fN(c[k])}`), com = K.filter(k => !zero(m[k]) || !zero(c[k]));
    const dobro = (a, b) => com.length && com.every(k => !zero(b[k]) && ig(a[k], 2 * (+b[k] || 0)));
    let titulo, dica;
    if (dobro(c, m)) { titulo = 'Valores em dobro no razão'; dica = 'O razão tem exatamente o dobro do app. Confira no B2Click se o caixa foi lançado duas vezes; não mude o app antes disso.'; }
    else if (dobro(m, c)) { titulo = 'Valores em dobro no app'; dica = 'O app tem exatamente o dobro do razão. Confira o print e corrija o caixa.'; }
    else if (zero(ef)) { titulo = 'Valores trocados, sem mudar o saldo'; dica = 'A diferença se anula (por exemplo, sobra transferida ou valor informado). Só confira.'; }
    else {
      const s = dif.length === 1 ? dif[0] : null;
      if (s && zero(m[s])) { titulo = `${NOME[s]} de ${fN(c[s])} não está no app`; dica = 'Compare com a fita ou o print. Se estiver lá, edite o caixa e inclua.'; }
      else if (s && zero(c[s])) { titulo = `${NOME[s]} de ${fN(m[s])} só está no app`; dica = 'Veja se é ajuste que ainda não foi feito no B2Click.'; }
      else { titulo = s ? `${NOME[s]} diferente em ${fN(Math.abs(r2(m[s] - c[s])))}` : 'Valores diferentes do razão'; dica = 'Compare com a fita. Se há ajuste pedido, veja se já foi feito no B2Click.'; }
    }
    return { ...base, nivel: zero(ef) ? 'medio' : 'alto', efeito: ef, titulo, det, dica };
  }

  /** Lançamentos do POSTO (depósito, saque, entrada, saída) × outros lançamentos do razão. */
  function doPosto(d, app, outros) {
    const I = [], A = app.filter(m => temV(m)).map(m => ({ v: mov(m), m })), R = (outros || []).map(o => ({ v: r2((+o.credito || 0) - (+o.debito || 0)), o })).filter(x => !zero(x.v));
    const it = (m, x) => ({ data: d, mov: m ? m.id : null, cod: null, nome: m ? 'POSTO' + (m.transacao ? ' · ' + m.transacao : '') : 'POSTO', orig: 'razao', nivel: 'alto', det: [], ...x }), hist = L => L.map(x => `Razão: ${x.o.hist} ${fN(x.v)}`);
    const anula = A.filter(a => zero(a.v)); tira(A, anula);
    A.slice().forEach(a => { const u = combina(R, a.v); if (u) { tira(R, u); tira(A, [a]); } });
    R.slice().forEach(x => { const u = combina(A, x.v); if (u) { tira(A, u); tira(R, [x]); } });
    A.slice().forEach(a => { const u = combina(R, -a.v); if (u) { tira(R, u); tira(A, [a]); I.push(it(a.m, { efeito: r2(2 * a.v), titulo: a.v > 0 ? 'Lançado como entrada, mas no razão é saída' : 'Lançado como saída, mas no razão é entrada', det: [`App: ${a.v > 0 ? 'entrada' : 'saída'} de ${fN(Math.abs(a.v))}`, ...hist(u)], dica: 'Edite o lançamento e troque o valor de lado. O erro conta em dobro no saldo.' })); } });
    A.forEach(a => I.push(it(a.m, { efeito: a.v, titulo: `${a.v > 0 ? 'Entrada' : 'Saída'} de ${fN(Math.abs(a.v))} só está no app`, dica: 'Veja se a planilha já foi lançada no B2Click ou se o valor é um acerto de outro dia.' })));
    R.forEach(x => I.push(it(null, { efeito: r2(-x.v), titulo: `${x.v > 0 ? 'Entrada' : 'Saída'} de ${fN(Math.abs(x.v))} só está no razão`, det: hist([x]), dica: 'Inclua no app em Caixas › + Lançamento POSTO, se estiver certo.' })));
    anula.forEach(a => I.push(it(a.m, { nivel: 'medio', efeito: 0, titulo: `Entrada e saída de ${fN(a.m.suprimento)} no mesmo lançamento`, dica: 'Uma anula a outra e o saldo não muda. Confira se era isso mesmo.' })));
    return I;
  }

  /** Fita do operador × app. Vale o valor atual ou o do print: ajuste feito pelo gerente não acusa diferença. */
  function daFita(d, app, pdv) {
    const I = [], usado = new Set();
    pdv.forEach(p => {
      const v = p.val || {}, n = NORM((p.operador || {}).nome), livre = app.filter(m => !usado.has(m.id));
      let m = livre.find(q => q.pdv_id === p.id) || livre.find(q => p.mov_id && q.id === p.mov_id) || livre.find(q => q.cod && +q.cod === +p.cod);
      if (!m) { const c = livre.filter(q => { const x = NORM(q.nome); return x[0] && x[0] === n[0] && (!x[1] || !n[1] || n.includes(x[1])); }); m = c.find(q => q.inicio && String(q.inicio).slice(0, 5) === String(p.abertura || '').slice(0, 5)) || (c.length === 1 ? c[0] : null); }
      const nome = m ? m.nome : (p.operador || {}).nome || p.nomeFita || '';
      if (!m) { I.push({ data: d, mov: null, cod: p.cod, nome, orig: 'fita', nivel: 'alto', efeito: null, titulo: 'Fechamento enviado sem caixa no app', det: [], dica: 'O operador enviou a fita, mas o caixa não está lançado. Suba o print.' }); return; }
      usado.add(m.id);
      const F = { sangria: v.sangrias, informado: v.informado, suprimento: v.suprimento }, dif = K.filter(k => F[k] != null && F[k] !== '' && !ig(F[k], m[k]) && !(m[k + '_pdv'] != null && ig(F[k], m[k + '_pdv'])));
      if (dif.length) I.push({ data: d, mov: m.id, cod: m.cod, nome, orig: 'fita', nivel: 'alto', efeito: null, titulo: dif.length === 1 && zero(m[dif[0]]) ? `${NOME[dif[0]]} de ${fN(F[dif[0]])} da fita não subiu no app` : 'Diferente da fita do operador', det: dif.map(k => `${NOME[k]}: app ${fN(m[k])} · fita ${fN(F[k])}`), dica: 'Abra a fita em Enviados pelos operadores, confira e edite o caixa.' });
      if (p.cod && m.cod && +p.cod !== +m.cod) I.push({ data: d, mov: m.id, cod: m.cod, nome, orig: 'fita', nivel: 'medio', efeito: 0, titulo: `Código diferente: app ${m.cod}, fita ${p.cod}`, det: [], dica: 'Veja no B2Click qual é o certo e corrija em Cód. abertura.' });
    });
    return I;
  }

  /** Sentido errado que dá para ver sem o razão (depósito lançado em entrada). */
  function sentido(d, app) {
    const SAI = /^(deposito|depósito|saque fazenda|saida|saída|fundo fixo)/i, ENT = /^(saque emergencial|entrada)/i;
    return app.filter(m => { const t = String(m.transacao || '').trim(), v = mov(m); return SAI.test(t) && v > 0.004 || ENT.test(t) && v < -0.004; }).map(m => { const v = mov(m); return { data: d, mov: m.id, cod: null, nome: 'POSTO · ' + m.transacao, orig: 'app', nivel: 'alto', efeito: r2(2 * v), titulo: v > 0 ? 'Saída lançada na coluna de entrada' : 'Entrada lançada na coluna de saída', det: [`Valor ${fN(Math.abs(v))}`], dica: 'Edite o lançamento e troque o valor de lado. O erro conta em dobro no saldo.' }; });
  }

  /** Razão incompleto. Para cada dia com saldo no razão: turnos do app que ainda não estão nele, somando os dias desde a última vez que o saldo bateu
   * (o saldo do razão é acumulado: turno que falta num dia deixa errado o saldo dos dias seguintes). Devolve Map(dia -> {n, valor, dia: valor só do dia, L: [turnos]}). */
  function faltam(o) {
    const F = new Map(), rz = o.razao.filter(x => x.saldo != null).sort((a, b) => a.data < b.data ? -1 : 1); if (!rz.length) return F;
    const porDia = new Map(); o.movs.forEach(m => { if (!m.cof && (m.tipo === 'CAIXA' || (m.cod && m.tipo !== 'POSTO' && m.tipo !== 'FECHAMENTO')) && temV(m)) { if (!porDia.has(m.data)) porDia.set(m.data, []); porDia.get(m.data).push(m); } });
    let ac = [], ant = null;
    rz.forEach(x => {
      const doDia = [];
      if (ant) {   // dias sem razão no meio: só contam se o razão seguinte abre com o mesmo saldo (o movimento deles não está lá)
        const abre = r2(x.saldo - (+x.creditos || 0) + (+x.debitos || 0));
        if (ig(abre, ant.saldo)) for (let d = somaD(ant.data, 1); d < x.data; d = somaD(d, 1)) (porDia.get(d) || []).forEach(m => ac.push(m));
      }
      if (x.caixas) pares(x.caixas, porDia.get(x.data) || []).forEach(([c, m]) => { if (!c) { ac.push(m); doDia.push(m); } });
      if (Math.abs(r2(o.saldo(x.data) - x.saldo)) < 1) ac = [];
      if (ac.length) F.set(x.data, { n: ac.length, valor: r2(ac.reduce((s, m) => s + mov(m), 0)), dia: r2(doDia.reduce((s, m) => s + mov(m), 0)), L: ac.slice() });
      ant = x;
    });
    return F;
  }

  /** o = {movs, razao, pdv, saldo(dia), usaRazao, usaFita, hoje, dias} */
  function analisa(o) {
    const porDia = new Map(), D = d => { if (!porDia.has(d)) porDia.set(d, []); return porDia.get(d); };
    o.movs.forEach(m => { if (!m.cof) D(m.data).push(m); });
    const rz = o.usaRazao === false ? [] : o.razao.filter(x => x.saldo != null).sort((a, b) => a.data < b.data ? -1 : 1), R = new Map(rz.map(x => [x.data, x]));
    /* último dia em que o saldo bateu (até R$ 1,00): o que ficou para trás já se compensou */
    let base = null; rz.forEach(x => { if (Math.abs(r2(o.saldo(x.data) - x.saldo)) < 1) base = x.data; });
    const ult = rz.length ? rz[rz.length - 1].data : null, ini = rz.length ? (base || rz[0].data) : null, antes = ini ? r2(o.saldo(ini) - R.get(ini).saldo) : 0;
    const itens = [], espera = [], corte = somaD(o.hoje, -(o.dias || 15)); let vEsp = 0;
    const doDia = d => porDia.get(d) || [], jaViu = new Set();
    if (ult) for (let d = somaD(ini, 1); d <= ult; d = somaD(d, 1)) {
      const app = doDia(d), x = R.get(d), cx = app.filter(m => m.tipo === 'CAIXA' || m.cod), po = app.filter(m => !(m.tipo === 'CAIXA' || m.cod));
      if (!x) { const v = r2(app.reduce((s, m) => s + mov(m), 0)); if (app.some(temV)) { espera.push({ data: d, n: cx.filter(temV).length, valor: v }); vEsp = r2(vEsp + v); } continue; }
      if (!x.caixas) { const ant = R.get(somaD(d, -1)); if (ant) { const v = r2(app.reduce((s, m) => s + mov(m), 0) - (x.saldo - ant.saldo)); if (!zero(v)) itens.push({ data: d, mov: null, cod: null, nome: 'Dia inteiro', orig: 'razao', nivel: 'alto', efeito: v, titulo: 'Movimento do dia diferente do razão', det: [], dica: 'Este razão foi gravado sem os caixas. Suba o relatório de novo para ver qual é.' }); } continue; }
      if (!x.caixas.length) { const v = r2(cx.reduce((s, m) => s + mov(m), 0)); if (cx.some(temV)) { espera.push({ data: d, n: cx.filter(temV).length, valor: v }); vEsp = r2(vEsp + v); } }
      else pares(x.caixas, cx).forEach(([c, m, oc]) => { if (!c && o.parcial !== false) { const v = mov(m); let e = espera.find(y => y.data === d); if (!e) espera.push(e = { data: d, n: 0, valor: 0 }); e.n++; e.valor = r2(e.valor + v); vEsp = r2(vEsp + v); if (d < somaD(ult, -3)) itens.push({ ...doCaixa(d, c, m), nivel: 'medio', efeito: 0, titulo: 'Turno que ainda não está no razão', dica: 'Há dias mais novos no razão e este turno não apareceu. Veja no B2Click se ele foi liberado; se já foi, suba o razão de novo.' }); return; } const i = doCaixa(d, c, m, oc); if (i) itens.push(i); });
      itens.push(...doPosto(d, po, x.outros));
    }
    itens.forEach(i => i.mov && jaViu.add(i.mov));
    for (const [d, app] of porDia) if (d > corte && !(ini && d <= ini)) sentido(d, app.filter(m => m.tipo === 'POSTO')).forEach(i => { if (!jaViu.has(i.mov)) { if (!(ult && d <= ult)) i.fora = true; itens.push(i); } });
    if (o.usaFita !== false) { const P = new Map(); o.pdv.forEach(p => { if (p.status !== 'EXCLUIDO' && p.val && p.data > corte) { if (!P.has(p.data)) P.set(p.data, []); P.get(p.data).push(p); } });
      for (const [d, L] of P) daFita(d, doDia(d).filter(m => m.tipo === 'CAIXA' && m.origem !== 'RAPIDO'), L).forEach(i => itens.push(i)); }
    itens.forEach(i => { i.id = [i.orig, i.mov || i.cod || 'x', i.titulo.replace(/[^\wÀ-ú]+/g, '').slice(0, 60)].join('~'); i.sig = [i.titulo, ...i.det, i.efeito == null ? '' : i.efeito].join('|'); });
    itens.sort((a, b) => (a.nivel === 'medio') - (b.nivel === 'medio') || (a.data < b.data ? 1 : a.data > b.data ? -1 : 0) || Math.abs(b.efeito || 0) - Math.abs(a.efeito || 0));
    let conta = null;
    if (ult) { const total = r2(o.saldo(ult) - R.get(ult).saldo), ver = r2(itens.filter(i => i.orig !== 'fita' && !i.fora).reduce((s, i) => s + (i.efeito || 0), 0)); conta = { ult, ini, total, antes, espera: vEsp, verificar: ver, resto: r2(total - antes - vEsp - ver) }; }
    return { itens, espera, conta };
  }
  self.VERIFICA = { analisa, faltam, pares, versao: '1.1.0' };
})();
