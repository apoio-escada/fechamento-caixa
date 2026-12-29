/* Cofre 1.0.0: sangrias para o cofre e suprimentos do cofre lançados pelo operador durante o turno.
 * A mesma conta nos dois apps (PDV Fechamento e Conferência de Caixas): compara o que foi lançado no app com a fita do fechamento
 * e diz quais lançamentos a fita já inclui (para não contar o dinheiro duas vezes). */
(function () {
  const r2 = x => Math.round((+x || 0) * 100) / 100, igual = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.005, MIN = 60000;
  const ms = (dia, hora) => new Date(dia + 'T' + (String(hora).length === 5 ? hora + ':00' : hora) + '-03:00').getTime(), quando = x => new Date(String(x.em).slice(0, 19) + '-03:00').getTime();
  const valor = x => r2(x.valor_conferido != null ? x.valor_conferido : x.valor), vale = x => x && x.status !== 'CANCELADO';
  const hora = h => /^\d{2}:\d{2}/.test(String(h || '')) ? String(h).slice(0, 8) : '';
  /** Começo e fim do turno. Sem a hora na fita, usa o dia inteiro. */
  function turno(d) { const a = hora(d.abertura), f = hora(d.fechamento), ini = ms(d.data, a || '00:00:00'); let fim = f ? ms(d.data, f) : 0; if (f && fim < ini) fim += 86400000; return { ini, fim: fim || ini + (a ? 16 : 24) * 3600000, exato: !!(a && f) }; }
  /** d = fechamento (data, abertura, fechamento, sangrias, val); L = lançamentos do mesmo operador. */
  function concilia(d, L) {
    const v = d.val || {}, T = turno(d), l = (L || []).filter(x => { const q = quando(x); return vale(x) && q >= T.ini - 60 * MIN && q <= T.fim + 60 * MIN; }).sort((a, b) => quando(a) - quando(b));
    const fita = (d.sangrias || []).map((s, i) => ({ i, valor: s.valor, hora: s.hora || '' })).filter(s => s.valor != null), sg = l.filter(x => x.tipo === 'SG'), sp = l.filter(x => x.tipo === 'SP'), pares = {}, cobre = new Set(), usado = new Set();
    sg.forEach(x => { let m = null; fita.forEach(s => { if (usado.has(s.i) || !igual(s.valor, valor(x)) && !igual(s.valor, x.valor)) return; const dif = hora(s.hora) ? Math.abs(quando(x) - T.ini - ((ms(d.data, hora(s.hora)) - T.ini + 86400000) % 86400000)) : 1e12; if (!m || dif < m.dif) m = { i: s.i, dif }; }); if (m) { usado.add(m.i); pares[m.i] = x.id; cobre.add(x.id); } });
    let soApp = sg.filter(x => !cobre.has(x.id)), soFita = fita.filter(s => !usado.has(s.i));
    /* juntou duas sangrias em uma (ou o contrário): se a soma do que sobrou é a mesma, bate */
    if (soApp.length && soFita.length && igual(soApp.reduce((s, x) => s + valor(x), 0), soFita.reduce((s, x) => s + x.valor, 0))) { soFita.forEach(s => pares[s.i] = soApp[0].id); soApp.forEach(x => cobre.add(x.id)); soApp = []; soFita = []; }
    const depois = [], falta = [];
    soApp.forEach(x => { if (quando(x) <= T.fim) { cobre.add(x.id); falta.push(x); } else if (v.informado && igual(v.informado, valor(x))) cobre.add(x.id); /* é o dinheiro informado na fita que foi para o cofre */ else depois.push(x); });
    const spT = sp.filter(x => quando(x) <= T.fim), somaSp = r2(spT.reduce((s, x) => s + valor(x), 0)); spT.forEach(x => cobre.add(x.id));
    return { lanc: l, pares, cobre, falta: fita.length || v.sangrias != null ? falta : [], depois, soFita: sg.length ? soFita : [], sp: { n: spT.length, app: somaSp, fita: v.suprimento, ok: !!spT.length && igual(somaSp, v.suprimento) } };
  }
  /** Lançamento retroativo: o turno terminou em outro dia, mais de 6 h antes de a fita chegar ao app (o turno que vira a noite não conta). */
  function retro(d) {
    if (!d || !/^\d{4}-\d\d-\d\d$/.test(d.data || '')) return false; const a = hora(d.abertura), f = hora(d.fechamento), ini = ms(d.data, a || '00:00:00'); let fim = ms(d.data, f || '23:59:59'); if (fim < ini) fim += 86400000;
    const q = d.recebido_em || d.enviado_em || d.criado || '', ref = q ? (/Z$/.test(q) ? new Date(q).getTime() : quando({ em: q })) : Date.now(), dia = t => new Date(t - 3 * 3600000).toISOString().slice(0, 10); return ref - fim > 6 * 3600000 && dia(fim) < dia(ref);
  }
  self.COFRE = { retro, concilia, turno, valor, quando, vale };
})();
