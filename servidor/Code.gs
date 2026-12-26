/* =====================================================================
 * Fechamento de Caixa – Servidor (Google Apps Script) – Postos Pichilau
 * Versão 1.3.0 – 26/12/2026 (PDV Fechamento: app dos operadores de caixa, aba PdvFechamentos, ações pdv*)
 * 1.2.0 (relatórios de troco e fichas de banho: aba Relatorios, só gerente/quem gerencia/liberados)
 * Planilha "Fechamento de Caixa – Controle" (conta apoio.escadabr): uma aba por tipo de registro.
 * Cada linha guarda um registro do app em JSON (coluna Dados), com versão, data/hora e quem gravou.
 * Fichas (PDF/fotos) ficam na pasta do Drive "Fechamento de Caixa – Fichas".
 * Teams: avisos por webhook do Power Automate (Propriedades do script TEAMS_GRUPO e TEAMS_EU;
 * colados pelo gerente no app em Painel › Configurações; o link não volta para a tela).
 * Login: login único (código do colaborador do Parciais). Só entra quem está na aba Acessos (e o admin).
 * Níveis: VER (só olha), EDITAR (lança e envia), GERENCIAR (também Configurações, Teams e quem tem acesso).
 * ===================================================================== */
var VERSAO = '1.3.0';
var COLS = { cfg: 'Config', mov: 'Lancamentos', aj: 'Ajustes', dia: 'Dias', anx: 'Fichas', ff: 'FundoFixo', ffd: 'FundoFixoDespesas',
  razao: 'Razao', rzh: 'RazaoHistorico', rzarq: 'RazaoArquivos', fq: 'FormsFila', rel: 'Relatorios', pdv: 'PdvFechamentos' };
var PDV_DIAS = 45;   // o app do gerente recebe os fechamentos dos operadores dos últimos 45 dias (e os que ainda não foram conferidos)
var CAB = ['Id', 'Data', 'Dados', 'Versao', 'AtualizadoEm', 'Por'];
var ABA_APAGADOS = 'Apagados', CAB_APAGADOS = ['Colecao', 'Id', 'ApagadoEm', 'Por', 'DadosAntes'];
var ABA_LOG = 'Log';
var ABA_ACESSOS = 'Acessos', CAB_ACESSOS = ['Codigo', 'Nome', 'Nivel', 'AlteradoEm', 'Por'];
var ACESSO_INICIAL = [['3106', 'JOSE MAGNO', 'GERENCIAR']];   // gravado na 1ª vez que roda configurar()

function SS_() {
  var id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function luPlanilha_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('PARCIAIS_PLANILHA_ID') || '1mhCKpcluyXdppkSQNPDhqAadE8ezsWtKFYNmcA72Nmc'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function agora_() { return Utilities.formatDate(new Date(), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss.SSS"); }
function aba_(nome, cab) {
  var ss = SS_(), sh = ss.getSheetByName(nome);
  if (!sh) { sh = ss.insertSheet(nome); }
  if (sh.getLastRow() === 0) { sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#13509B').setFontColor('#fff'); sh.setFrozenRows(1); }
  return sh;
}

/** Rode uma vez no editor: cria as abas e a pasta das fichas. */
function configurar() {
  var ss = SS_(); ss.setSpreadsheetTimeZone('America/Recife');
  Object.keys(COLS).forEach(function (c) { var sh = aba_(COLS[c], CAB); sh.getRange('A:B').setNumberFormat('@'); sh.setColumnWidth(3, 420); });
  aba_(ABA_APAGADOS, CAB_APAGADOS); aba_(ABA_LOG, ['Quando', 'Quem', 'Acao', 'Detalhe']);
  var ac = aba_(ABA_ACESSOS, CAB_ACESSOS); ac.getRange('A:A').setNumberFormat('@');
  if (ac.getLastRow() < 2) ac.getRange(2, 1, ACESSO_INICIAL.length, 5).setValues(ACESSO_INICIAL.map(function (r) { return [r[0], r[1], r[2], agora_(), 'configurar']; }));
  pasta_();
  return 'ok';
}
function pasta_() {
  var pr = PropertiesService.getScriptProperties(), id = pr.getProperty('PASTA_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder('Fechamento de Caixa – Fichas'); pr.setProperty('PASTA_ID', f.getId()); return f;
}
function log_(quem, acao, det) { try { aba_(ABA_LOG, ['Quando', 'Quem', 'Acao', 'Detalhe']).appendRow([agora_(), quem, acao, String(det || '').slice(0, 500)]); } catch (e) { } }

/* ---------- acesso (aba Acessos) ---------- */
var NIVEIS = ['VER', 'EDITAR', 'GERENCIAR'];
function lerAcessos_() {
  var sh = aba_(ABA_ACESSOS, CAB_ACESSOS), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 5).getValues().filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { var nv = String(r[2] || '').toUpperCase().trim(); return { codigo: String(r[0]).trim(), nome: String(r[1] || ''), nivel: NIVEIS.indexOf(nv) >= 0 ? nv : 'VER', em: String(r[3] || ''), por: String(r[4] || '') }; });
}
/** Nível da pessoa no app: '' (sem acesso), VER, EDITAR ou GERENCIAR. O admin do login único é sempre GERENCIAR. */
function nivel_(p) {
  if (!p) return '';
  if (p.admin) return 'GERENCIAR';
  var c = String(p.codigo).toLowerCase(), a = lerAcessos_().filter(function (x) { return x.codigo.toLowerCase() === c; })[0];
  if (a) return a.nivel;
  if (ehGerente_(p)) return 'VER';
  if (ehLiderCaixa_(p)) return 'REL';   // 1.3.0: líder de caixa entra só na tela Relatórios, para anexar os relatórios do B2Click
  return relCancVer_(p) ? 'CANC' : '';   // 1.2.0: sem acesso ao app, mas liberado para ver o relatório de vendas canceladas
}
/** Líder de caixa: função do Parciais com "líder" e "caixa" (ex.: Líder de Caixa). Líder de pista não entra. */
function ehLiderCaixa_(p) { if (!p) return false; var f = luNorm_(p.funcao); return /lider|chefe|supervisor|encarregad/.test(f) && /caixa/.test(f); }
/** Situação dos anexos do B2Click (lembrete do líder de caixa no Parciais): o que falta, de quando até quando. */
function relTarefa_(p) {
  var hoje = new Date(), dia = function (d) { return Utilities.formatDate(d, 'America/Recife', 'yyyy-MM-dd'); }, ontem = dia(new Date(hoje.getTime() - 86400000)), ok = {}, cad = 1;
  lerAba_('rel').forEach(function (r) { var m = /^(troco|opnf|canc|forma)-(\d{4}-\d{2}-\d{2})$/.exec(String(r[0])); if (m && String(r[4]).slice(0, 10) > m[2]) (ok[m[1]] = ok[m[1]] || {})[m[2]] = 1; });
  lerAba_('cfg').forEach(function (r) { if (String(r[0]) === 'geral') { try { cad = Number(JSON.parse(r[2]).rel_tarefa) || 1; } catch (e) { } } });
  var l = ['troco', 'opnf', 'canc', 'forma'].map(function (t) { var o = ok[t] || {}, ini = Object.keys(o).sort()[0]; if (!ini) return { rel: t, n: 99, de: ontem.slice(0, 8) + '01', ate: ontem };
    var n = 0, de = ''; for (var i = 1; i <= 31; i++) { var d = dia(new Date(hoje.getTime() - i * 86400000)); if (d < ini) break; if (!o[d]) { n++; de = d; } } return { rel: t, n: n, de: de, ate: ontem }; });
  return { ok: true, liderCaixa: ehLiderCaixa_(p), falta: l.filter(function (x) { return x.n >= cad; }) };
}
/* 1.2.0: gerente (Parciais) vê o app; relatórios financeiros só para gerente, quem gerencia e códigos liberados (propriedade REL_CODIGOS) */
function ehGerente_(p) { return !!p && (p.papel === 'gerente' || (p.perfis && p.perfis.comanda === 'GERENTE')); }
function relCodigos_() { return String(PropertiesService.getScriptProperties().getProperty('REL_CODIGOS') || '').split(/[,;\s]+/).filter(String); }
function relPode_(p, nv) { if (!p) return false; if (p.admin || nv === 'GERENCIAR' || ehGerente_(p) || ehLiderCaixa_(p)) return true; var c = String(p.codigo).toLowerCase(); return relCodigos_().some(function (x) { return x.toLowerCase() === c; }); }
function relAcessos_(b, quem) {
  var pr = PropertiesService.getScriptProperties();
  if (b.codigos != null) { var l = String(b.codigos).split(/[,;\s]+/).filter(String).map(function (x) { return x.trim(); }); pr.setProperty('REL_CODIGOS', l.join(',')); log_(quem, 'relAcessos', l.join(',')); }
  return { ok: true, codigos: relCodigos_() };
}
/* 1.2.0: vendas canceladas – o gerente/admin define, por grupo (caixa, líder, frentista, trocador), se vê: nao | proprio | todos */
var REL_GRUPOS = ['caixa', 'lider', 'frentista', 'trocador'];
function grupoDe_(p) { var pf = (p && p.perfis) || {}; if (pf.comanda === 'LIDER') return 'lider'; if (pf.comanda === 'CAIXA') return 'caixa'; if (pf.troca === 'TROCADOR') return 'trocador'; return 'frentista'; }
function relCancCfg_() { var o = {}; try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty('REL_CANC_VIS') || '{}') || {}; } catch (e) { } var r = {}; REL_GRUPOS.forEach(function (g) { r[g] = /^(proprio|todos)$/.test(o[g]) ? o[g] : 'nao'; }); return r; }
function relCancVer_(p) { if (!p || p.admin || ehGerente_(p)) return ''; var v = relCancCfg_()[grupoDe_(p)]; return v === 'nao' ? '' : v; }
function relCancSalvar_(b, quem) { var o = relCancCfg_(); REL_GRUPOS.forEach(function (g) { if (b.vis && /^(nao|proprio|todos)$/.test(b.vis[g])) o[g] = b.vis[g]; });
  PropertiesService.getScriptProperties().setProperty('REL_CANC_VIS', JSON.stringify(o)); log_(quem, 'relCancVis', JSON.stringify(o)); return { ok: true, vis: o }; }
function nomeN_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function mesmoNome_(a, b) { a = nomeN_(a); b = nomeN_(b); if (!a || !b) return false; if (a === b) return true; var c = a.length < b.length ? a : b, l = a.length < b.length ? b : a; return c.split(' ').length >= 2 && (l + ' ').indexOf(c + ' ') === 0; }
/** colaboradores do posto (nome e grupo), para separar caixas, líderes e frentistas nos relatórios */
function colabsRel_(p) { try { var cf = luCfgs_(), l = [], vistos = {}; Object.keys(cf).forEach(function (po) { if (p.posto && p.posto !== '*' && String(po) !== String(p.posto)) return;
  cf[po].colaboradores.forEach(function (k) { if (!k.nome || vistos[k.cod]) return; vistos[k.cod] = 1; l.push({ nome: k.nome, grupo: grupoDe_({ perfis: luPerfis_('', k.funcao) }), funcao: k.funcao, ativo: k.ativo }); }); });
  luUsuariosParciais_().forEach(function (u) { if (u.ativo && u.codigo && !vistos[u.codigo] && u.papel === 'lider') { vistos[u.codigo] = 1; l.push({ nome: u.nome, grupo: 'lider', funcao: 'Líder', ativo: true }); } }); return l; } catch (e) { return []; } }
/* 1.2.0: conferência das fichas de banho com o app do Banho – lê pelo Parciais com a sessão do próprio usuário (sem chave nova) */
function parciaisUrl_() { var u = PropertiesService.getScriptProperties().getProperty('PARCIAIS_URL'); if (u) return u;
  try { var js = UrlFetchApp.fetch('https://apoio-escada.github.io/parciais-venda/config.js', { muteHttpExceptions: true }).getContentText(); var m = /(https:\/\/script\.google\.com\/macros\/s\/[^'"\s]+\/exec)/.exec(js); if (m) return m[1]; } catch (e) { } return ''; }
function banhoComparar_(b) { var u = parciaisUrl_(); if (!u) return { ok: false, erro: 'Não achei o endereço do Parciais.' }; var out = { ok: true };
  ['banhoEconomia', 'banhoOpnf'].forEach(function (ac) { try { var r = UrlFetchApp.fetch(u, { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ action: ac, tok: b.tok, posto: String(b.posto || '16'), de: String(b.de || ''), ate: String(b.ate || '') }), muteHttpExceptions: true, followRedirects: true });
    var j = JSON.parse(r.getContentText()); if (j && j.r && typeof j.r === 'object' && !('erro' in j)) j = j.r; if (j && j.erro) out[ac] = { erro: j.msg || j.erro }; else out[ac] = j; } catch (e) { out[ac] = { erro: 'O Parciais não respondeu.' }; } });
  return out; }
function codigosGerentes_() { try { return luUsuariosParciais_().filter(function (u) { return u.ativo && u.papel === 'gerente' && u.codigo; }).map(function (u) { return u.codigo; }); } catch (e) { return []; } }
function acessosListar_() { return { ok: true, lista: lerAcessos_() }; }
/** lista: [{codigo, nivel}] (lista completa; o nome vem do cadastro do Parciais). */
function acessosSalvar_(lista, quem) {
  if (!Array.isArray(lista)) return { ok: false, erro: 'Lista inválida.' };
  var vistos = {}, linhas = [], em = agora_(), antes = {};
  lerAcessos_().forEach(function (a) { antes[a.codigo.toLowerCase()] = a; });
  for (var i = 0; i < lista.length; i++) {
    var cod = String(lista[i].codigo || '').trim(), nv = String(lista[i].nivel || '').toUpperCase();
    if (!cod || vistos[cod.toLowerCase()]) continue;
    if (NIVEIS.indexOf(nv) < 0) return { ok: false, erro: 'Nível inválido para ' + cod + '.' };
    var a = antes[cod.toLowerCase()], pe = null;
    if (!a || a.nivel !== nv) { pe = luPessoa_(cod); if (!pe) return { ok: false, erro: 'Código ' + cod + ' não encontrado (ou inativo) no cadastro do Parciais.' }; }
    vistos[cod.toLowerCase()] = 1;
    linhas.push([cod, pe ? pe.nome : a.nome, nv, a && a.nivel === nv ? a.em : em, a && a.nivel === nv ? a.por : quem]);
  }
  if (!linhas.some(function (r) { return r[2] === 'GERENCIAR'; })) return { ok: false, erro: 'Deixe pelo menos uma pessoa com o nível Gerenciar.' };
  var sh = aba_(ABA_ACESSOS, CAB_ACESSOS), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, 5).clearContent();
  sh.getRange(2, 1, linhas.length, 5).setValues(linhas);
  log_(quem, 'acessos', linhas.map(function (r) { return r[0] + ':' + r[2]; }).join(' '));
  return { ok: true, lista: lerAcessos_() };
}

/* ---------- web ---------- */
function doGet(e) {
  var a = (e && e.parameter && e.parameter.acao) || '';
  if (a === 'acessos') return json_({ ok: true, codigos: lerAcessos_().map(function (x) { return x.codigo; }).concat(codigosGerentes_()) });   // só os códigos (menu Apps)
  return json_({ ok: true, app: 'Fechamento de Caixa', versao: VERSAO, hora: agora_() });
}

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    if (b.robo) return json_(robo_(b));
    var lu = luAcao_(b, 'fechamento'); if (lu) return json_(lu);
    var p = luSessao_(b.tok);
    if (!p) return json_({ ok: false, erro: 'SESSAO', msg: 'Sua sessão terminou. Entre de novo.' });
    if (String(b.action || '').indexOf('pdv') === 0) return json_(pdvAcao_(b, p));   // 1.3.0: app dos operadores
    var nv = nivel_(p);
    if (!nv) return json_({ ok: false, erro: 'SEM_ACESSO', msg: 'Você ainda não tem acesso ao Fechamento de Caixa. Peça ao gerente para liberar o seu código.' });
    var quem = p.nome + ' (' + p.codigo + ')', grava = nv !== 'VER' && nv !== 'CANC' && nv !== 'REL', gerencia = nv === 'GERENCIAR';
    if (nv === 'CANC' && b.action !== 'carregar') return json_({ ok: false, erro: 'SO_LEITURA', msg: 'Seu acesso é só para ver o relatório de vendas canceladas.' });
    if (nv === 'REL' && ['carregar', 'salvar', 'banhoComparar'].indexOf(b.action) < 0 && b.action !== 'relTarefa') return json_({ ok: false, erro: 'SO_RELATORIOS', msg: 'Seu acesso é só para os relatórios do B2Click.' });
    var negado = { ok: false, erro: 'SO_LEITURA', msg: 'Seu acesso é só para ver. Peça ao gerente para liberar a edição.' };
    var soGerente = { ok: false, erro: 'SO_GERENTE', msg: 'Só quem gerencia o app pode fazer isso.' };
    switch (b.action) {
      case 'carregar': return json_(carregar_(b.desde, p, nv));
      case 'relCancVis': return json_(gerencia || ehGerente_(p) ? relCancSalvar_(b, quem) : soGerente);
      case 'relTarefa': return json_(relPode_(p, nv) ? relTarefa_(p) : soGerente);
      case 'banhoComparar': return json_(relPode_(p, nv) ? banhoComparar_(b) : soGerente);
      case 'salvar': {
        var soRel = !grava && relPode_(p, nv) && Array.isArray(b.ops) && b.ops.every(function (o) { return o && o.col === 'rel' && o.data != null; });   // líder de caixa e gerente anexam relatórios, sem apagar
        return json_(grava || soRel ? salvar_(b.ops, quem, gerencia, relPode_(p, nv)) : negado);
      }
      case 'relAcessos': return json_(gerencia || ehGerente_(p) ? relAcessos_(b, quem) : soGerente);
      case 'arquivoEnviar': return json_(grava ? arquivoEnviar_(b, quem) : negado);
      case 'arquivoBaixar': return json_(arquivoBaixar_(b.id));
      case 'arquivoApagar': return json_(grava ? arquivoApagar_(b.id, quem) : negado);
      case 'teams': return json_(grava ? teams_(b, quem) : negado);
      case 'teamsConfig': return json_(gerencia ? teamsConfig_(b, quem) : soGerente);
      case 'acessosListar': return json_(gerencia ? acessosListar_() : soGerente);
      case 'acessosSalvar': return json_(gerencia ? acessosSalvar_(b.lista, quem) : soGerente);
      case 'roboCodigo': return json_(gerencia ? roboCodigo_(quem) : soGerente);
    }
    return json_({ ok: false, erro: 'Ação desconhecida: ' + b.action });
  } catch (err) {
    return json_({ ok: false, erro: 'Falha no servidor: ' + (err && err.message || err) });
  }
}

/* ---------- registros ---------- */
function lerAba_(col) {
  var sh = aba_(COLS[col], CAB), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, CAB.length).getValues();
}
function carregar_(desde, p, nv) {
  var docs = {}, max = desde || '', rel = relPode_(p, nv), cv = rel ? 'todos' : relCancVer_(p);
  var corte = Utilities.formatDate(new Date(Date.now() - PDV_DIAS * 86400000), 'America/Recife', 'yyyy-MM-dd');
  Object.keys(COLS).forEach(function (c) {
    docs[c] = [];
    if (nv === 'CANC' && c !== 'rel' && c !== 'cfg') return;   // só vê o relatório de canceladas
    if (nv === 'REL' && c !== 'rel' && c !== 'cfg' && c !== 'mov') return;
    if (c === 'rel' && !rel && !cv) return;
    lerAba_(c).forEach(function (r) {
      var em = String(r[4] || ''); if (!r[0]) return;
      if (desde && em <= desde) return;
      if (c === 'rel' && !rel && String(r[0]).indexOf('canc-') !== 0) return;
      var d = null; try { d = JSON.parse(r[2]); } catch (e) { return; }
      if (c === 'pdv' && !desde && d.status === 'CONFERIDO' && String(d.data) < corte) return;
      if (c === 'rel' && !rel && cv === 'proprio') d.linhas = (d.linhas || []).filter(function (x) { return mesmoNome_(x[5], p.nome); });
      if (nv === 'REL' && c === 'mov') { if (d.tipo !== 'CAIXA') return; d = { data: d.data, tipo: d.tipo, cod: d.cod, turno: d.turno, nome: d.nome }; }   // só o nome do operador de cada abertura
      if (nv === 'REL' && c === 'cfg' && String(r[0]) !== 'geral') return;
      if (nv === 'REL' && c === 'cfg') d = { unidade: d.unidade, rel_troco_alto: d.rel_troco_alto, rel_troco_medio: d.rel_troco_medio, rel_canc_alto: d.rel_canc_alto, rel_tarefa: d.rel_tarefa };
      docs[c].push({ id: String(r[0]), data: d, v: Number(r[3]) || 1 });
      if (em > max) max = em;
    });
  });
  var apagados = [];
  if (desde) {
    var sh = aba_(ABA_APAGADOS, CAB_APAGADOS), n = sh.getLastRow();
    if (n > 1) sh.getRange(2, 1, n - 1, 3).getValues().forEach(function (r) { var em = String(r[2]); if (em > desde) { apagados.push({ col: r[0], id: String(r[1]) }); if (em > max) max = em; } });
  }
  var pr = PropertiesService.getScriptProperties();
  return { ok: true, versao: VERSAO, ate: max || agora_(), completo: !desde, docs: docs, apagados: apagados,
    pessoa: { codigo: p.codigo, nome: p.nome, nivel: nv, gerente: nv === 'GERENCIAR', admin: !!p.admin, edita: nv !== 'VER' && nv !== 'CANC' && nv !== 'REL', rel: rel, liderCaixa: ehLiderCaixa_(p), relCanc: cv || '', grupo: grupoDe_(p), ehGerente: ehGerente_(p) },
    relCodigos: (nv === 'GERENCIAR' || ehGerente_(p)) ? relCodigos_() : [],
    relCancVis: (nv === 'GERENCIAR' || ehGerente_(p)) ? relCancCfg_() : null,
    colabs: rel ? colabsRel_(p) : [],
    teams: { grupo: !!pr.getProperty('TEAMS_GRUPO'), eu: !!pr.getProperty('TEAMS_EU') },
    robo: { visto: pr.getProperty('ROBO_VISTO') || '', versao: pr.getProperty('ROBO_VERSAO') || '', chave: !!pr.getProperty('ROBO_CHAVE_H') } };
}
/** ops: [{col, id, data}] (data null = apagar). Grava tudo de uma vez, com trava. */
function salvar_(ops, quem, gerencia, rel) {
  if (!ops || !ops.length) return { ok: true, n: 0 };
  if (ops.length > 500) return { ok: false, erro: 'Muitos registros de uma vez (máx. 500).' };
  var lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    var porCol = {}, em = carimbo_(), res = [];
    ops.forEach(function (o) {
      if (!COLS[o.col]) throw new Error('Coleção inválida: ' + o.col);
      if (o.col === 'rel' && !rel) throw new Error('Os relatórios financeiros são só para o gerente e quem foi liberado.');
      if (!o.id || String(o.id).length > 120) throw new Error('Id inválido.');
      (porCol[o.col] = porCol[o.col] || []).push(o);
    });
    Object.keys(porCol).forEach(function (c) {
      var sh = aba_(COLS[c], CAB), n = sh.getLastRow();
      var ids = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
      var vers = n > 1 ? sh.getRange(2, 4, n - 1, 1).getValues().map(function (r) { return Number(r[0]) || 1; }) : [];
      var apagar = [], novas = [];
      porCol[c].forEach(function (o) {
        var id = String(o.id), i = ids.indexOf(id);
        if (o.data == null) {
          if (i >= 0) { var antes = sh.getRange(i + 2, 3).getValue(); apagar.push(i + 2); aba_(ABA_APAGADOS, CAB_APAGADOS).appendRow([c, id, em, quem, String(antes).slice(0, 45000)]); ids[i] = '\u0000'; }
          res.push({ col: c, id: id, v: 0 }); return;
        }
        var txt = JSON.stringify(o.data); if (txt.length > 48000) throw new Error('Registro grande demais (' + id + ').');
        var data = String(o.data.data || o.data.dia || o.data.periodo_ini || '').slice(0, 10);
        if (i >= 0) { var v = vers[i] + 1; vers[i] = v; sh.getRange(i + 2, 2, 1, 5).setValues([[data, txt, v, em, quem]]); res.push({ col: c, id: id, v: v }); }
        else { var k = novas.findIndex(function (x) { return x[0] === id; }); if (k >= 0) novas[k] = [id, data, txt, 1, em, quem]; else novas.push([id, data, txt, 1, em, quem]); res.push({ col: c, id: id, v: 1 }); }
      });
      if (novas.length) sh.getRange(sh.getLastRow() + 1, 1, novas.length, CAB.length).setValues(novas);
      apagar.sort(function (a, b) { return b - a; }).forEach(function (l) { sh.deleteRow(l); });
    });
    pdvFormas_(ops);
    return { ok: true, em: em, res: res };
  } finally { lock.releaseLock(); }
}

/** Data/hora da gravação, sempre maior que a anterior (a sincronização pede "o que mudou depois de X"). */
function carimbo_() {
  var pr = PropertiesService.getScriptProperties(), ult = pr.getProperty('ULT_EM') || '', em = agora_();
  if (em <= ult) em = ult + '1';   // mesma hora da gravação anterior: um sufixo mantém a ordem
  pr.setProperty('ULT_EM', em); return em;
}

/* ---------- 1.3.0: PDV Fechamento (app dos operadores: /fechamento-caixa/pdv/) ----------
 * Quem entra: caixa e líder do posto (função no Parciais), gerente/admin, quem já tem acesso ao Fechamento e códigos liberados (cfg/pdv).
 * O operador só lista, abre arquivos e corrige o que ele mesmo enviou. Não recebe nenhum outro dado do Fechamento. */
function pdvCfg_() { var o = {}; lerAba_('cfg').forEach(function (r) { if (String(r[0]) === 'pdv') { try { o = JSON.parse(r[2]) || {}; } catch (e) { } } }); return o; }
/** Nomes e códigos das formas de pagamento, aprendidos do relatório por forma (ajuda o leitor da fita). */
function pdvFormas_(ops) {
  try { var l = (ops || []).filter(function (o) { return o.col === 'rel' && String(o.id).indexOf('forma-') === 0 && o.data; }); var pr = PropertiesService.getScriptProperties(), m = JSON.parse(pr.getProperty('PDV_FORMAS') || '{}'), mud = false;
    l.forEach(function (o) { (o.data.linhas || []).forEach(function (x) { var c = Number(x[0]), n = String(x[1] || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (c && n && m[c] !== n) { m[c] = n; mud = true; } }); });
    if (mud) { var s = JSON.stringify(m); if (s.length < 8500) pr.setProperty('PDV_FORMAS', s); } return m; } catch (e) { return {}; }
}
function pdvPode_(p, c) {
  if (p.admin || ehGerente_(p)) return true;
  var cod = String(p.codigo).toLowerCase();
  if ((c.codigos || []).some(function (x) { return String(x).toLowerCase() === cod; })) return true;
  if (lerAcessos_().some(function (x) { return x.codigo.toLowerCase() === cod; })) return true;
  if (p.posto && p.posto !== '*' && String(p.posto) !== String(c.posto || '16')) return false;
  return (Array.isArray(c.grupos) ? c.grupos : ['caixa', 'lider']).indexOf(grupoDe_(p)) >= 0;
}
function pdvMeus_(p) {
  var l = []; lerAba_('pdv').forEach(function (r) { try { var d = JSON.parse(r[2]); if (d.operador && String(d.operador.codigo) === String(p.codigo)) { d.id = String(r[0]); l.push(d); } } catch (e) { } });
  return l.sort(function (a, b) { return String(b.enviado_em).localeCompare(String(a.enviado_em)); });
}
function pdvArqs_(d) { var o = {}, add = function (l) { (l || []).forEach(function (f) { if (f && f.asset) o[f.asset] = 1; }); };
  add(d.fotos); (d.despesas || []).forEach(function (x) { add(x.fotos); }); (d.cheques || []).forEach(function (x) { add(x.fotos); }); (d.ajustes || []).forEach(function (x) { add(x.fotos); add([x.audio]); }); return o; }
function pdvAcao_(b, p) {
  var c = pdvCfg_(); if (!pdvPode_(p, c)) return { ok: false, erro: 'SEM_ACESSO', msg: 'O PDV Fechamento é para os operadores de caixa. Peça ao gerente para liberar o seu código.' };
  var quem = p.nome + ' (' + p.codigo + ')';
  if (b.action === 'pdvLista') return { ok: true, versao: VERSAO, pessoa: { codigo: p.codigo, nome: p.nome }, cfg: { def: c.def || {}, formas: pdvFormas_([]), tol: c.tol || 1 }, lista: pdvMeus_(p).slice(0, 12) };
  if (b.action === 'pdvArquivo') return pdvArquivo_(b, quem);
  if (b.action === 'pdvBaixar') { var id = String(b.id || ''); return pdvMeus_(p).some(function (d) { return pdvArqs_(d)[id]; }) ? arquivoBaixar_(id) : { ok: false, erro: 'Arquivo não encontrado nos seus fechamentos.' }; }
  if (b.action === 'pdvEnviar') return pdvEnviar_(b, p, quem);
  return { ok: false, erro: 'Ação desconhecida: ' + b.action };
}
function pdvArquivo_(b, quem) {
  var mime = String(b.mime || '').split(';')[0]; if (!/^(image\/(jpeg|png|webp)|audio\/(webm|mp4|ogg|mpeg|aac|x-m4a))$/.test(mime)) return { ok: false, erro: 'Tipo de arquivo não aceito (' + mime + ').' };
  if (!b.b64) return { ok: false, erro: 'Arquivo vazio.' };
  var by = Utilities.base64Decode(b.b64); if (by.length > 12 * 1024 * 1024) return { ok: false, erro: 'Arquivo maior que 12 MB.' };
  var ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' }[mime] || 'm4a';
  var f = pasta_().createFile(Utilities.newBlob(by, mime, String(b.nome || 'PDV').replace(/[\\\/:*?"<>|]/g, '-').slice(0, 120) + '.' + ext)); f.setDescription('PDV Fechamento: enviado por ' + quem + ' em ' + agora_());
  return { ok: true, id: f.getId() };
}
/** Grava o fechamento do operador e já deixa o caixa pré-lançado (origem PDV) no Fechamento de Caixa. */
function pdvEnviar_(b, p, quem) {
  var d = b.doc || {}, v = d.val || {}, num = ['suprimento', 'dinheiro', 'trocos', 'sangrias', 'retiradas', 'liquido', 'informado', 'sf'];
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(String(d.data || ''))) return { ok: false, erro: 'Confira a data de abertura do turno.' };
  var dif = (new Date(d.data + 'T12:00:00Z').getTime() - Date.now()) / 86400000; if (dif > 1.5 || dif < -40) return { ok: false, erro: 'A data ' + d.data.split('-').reverse().join('/') + ' parece errada. Confira na fita.' };
  if (!/^\d{3,6}$/.test(String(d.cod || ''))) return { ok: false, erro: 'Confira o número do turno.' };
  for (var i = 0; i < num.length; i++) { if (typeof v[num[i]] !== 'number' || !isFinite(v[num[i]]) || Math.abs(v[num[i]]) > 9999999) return { ok: false, erro: 'Confira os valores do movimento em dinheiro.' }; }
  var lock = LockService.getScriptLock(); lock.waitLock(25000); var todos, movs;
  try { todos = lerAba_('pdv').map(function (r) { try { var x = JSON.parse(r[2]); x.id = String(r[0]); return x; } catch (e) { return {}; } });
    movs = lerAba_('mov').map(function (r) { try { var x = JSON.parse(r[2]); x.id = String(r[0]); return x; } catch (e) { return {}; } }); } finally { lock.releaseLock(); }
  var ant = b.corrige ? todos.filter(function (x) { return x.id === String(b.corrige); })[0] : null;
  if (b.corrige && (!ant || String(ant.operador.codigo) !== String(p.codigo))) return { ok: false, erro: 'Não achei o fechamento para corrigir.' };
  var outro = todos.filter(function (x) { return x.id && x.data === d.data && Number(x.cod) === Number(d.cod) && (!ant || x.id !== ant.id); })[0];
  if (outro) { if (String(outro.operador.codigo) !== String(p.codigo)) return { ok: false, erro: 'O turno ' + d.cod + ' já foi enviado por ' + outro.operador.nome + '. Confira o número na fita.' }; if (ant) return { ok: false, erro: 'Você já enviou o turno ' + d.cod + ' nesse dia.' }; ant = outro; }
  if (ant && ant.status === 'CONFERIDO') return { ok: false, erro: 'O gerente já conferiu esse turno. Fale com ele para corrigir.' };
  var id = ant ? ant.id : d.data + '-' + d.cod + '-' + Utilities.getUuid().slice(0, 6), em = agora_();
  delete d.id; d.operador = { codigo: String(p.codigo), nome: p.nome }; d.status = 'ENVIADO'; d.enviado_em = em; d.vezes = ant ? (ant.vezes || 1) + 1 : 1; if (ant) d.primeiro_envio = ant.primeiro_envio || ant.enviado_em;
  /* o que o gerente já tratou (despesa lançada, ajuste feito, cheque levado) continua tratado quando o operador corrige */
  if (ant) ['despesas', 'cheques', 'ajustes'].forEach(function (k) { (d[k] || []).forEach(function (x) { delete x.feito; delete x.feito_em; var y = (ant[k] || []).filter(function (z) { return z.id === x.id; })[0]; if (y && y.feito) { x.feito = y.feito; x.feito_em = y.feito_em || ''; } }); });
  else ['despesas', 'cheques', 'ajustes'].forEach(function (k) { (d[k] || []).forEach(function (x) { delete x.feito; delete x.feito_em; }); });
  var ops = [], n2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; }, novo = { sangria: n2(v.sangrias), informado: n2(v.informado), suprimento: n2(v.suprimento), sf: n2(v.sf) };
  var doDia = movs.filter(function (m) { return m.data === d.data && m.tipo === 'CAIXA'; }), igual = doDia.filter(function (m) { return Number(m.cod) === Number(d.cod) && m.origem !== 'RAPIDO'; })[0], meu = ant ? movs.filter(function (m) { return m.origem === 'PDV' && m.pdv_id === ant.id; })[0] : null;
  var nomes = nomeN_(p.nome).split(' '), curto = nomes.slice(0, 2).join(' ');
  if (meu && igual && igual.id !== meu.id) { ops.push({ col: 'mov', id: meu.id, data: null }); meu = null; }
  if (meu || (igual && igual.origem === 'PDV')) { var m = meu || igual, x = JSON.parse(JSON.stringify(m)); delete x.id; ['sangria', 'informado', 'suprimento', 'sf'].forEach(function (k) { x[k] = n2(novo[k] + (Number(m[k]) || 0) - (m[k + '_pdv'] == null ? Number(m[k]) || 0 : Number(m[k + '_pdv']))); x[k + '_pdv'] = novo[k]; }); x.cod = Number(d.cod); x.data = d.data; x.turno = d.turno || null; x.inicio = d.abertura || ''; x.pdv_id = id; x.alterado_em = em; ops.push({ col: 'mov', id: m.id, data: x }); d.mov_id = m.id; }
  else if (igual) { d.mov_id = igual.id; }   // o print do B2Click já foi lançado: não mexe
  else { var mid = d.data + '-pdv' + d.cod, ord = Math.max.apply(null, [0].concat(movs.filter(function (m) { return m.data === d.data; }).map(function (m) { return Number(m.ordem) || 0; }))) + 1;
    ops.push({ col: 'mov', id: mid, data: { data: d.data, ordem: ord, tipo: 'CAIXA', cod: Number(d.cod), turno: d.turno || null, inicio: d.abertura || '', nome: curto, transacao: 'Sangria/Deposito/VR. Infor.', sf: novo.sf, sangria: novo.sangria, informado: novo.informado, suprimento: novo.suprimento, sf_pdv: novo.sf, sangria_pdv: novo.sangria, informado_pdv: novo.informado, suprimento_pdv: novo.suprimento, origem: 'PDV', pdv_id: id, criado_em: em } }); d.mov_id = mid;
    doDia.forEach(function (m) { if (m.origem === 'RAPIDO' && ((m.cod && Number(m.cod) === Number(d.cod)) || (!m.cod && nomeN_(m.nome).split(' ')[0] === nomes[0]))) ops.push({ col: 'mov', id: m.id, data: null }); }); }
  ops.push({ col: 'pdv', id: id, data: d });
  var g = salvar_(ops, quem, false, false); if (!g.ok) return g; log_(quem, 'pdvEnviar', d.data + ' turno ' + d.cod + ' sf ' + novo.sf + (ant ? ' (correção)' : ''));
  return { ok: true, id: id };
}

/* ---------- arquivos (fichas, recibos, relatórios razão) ---------- */
function arquivoEnviar_(b, quem) {
  if (!b.b64) return { ok: false, erro: 'Arquivo vazio.' };
  var mime = String(b.mime || 'application/octet-stream');
  if (!/^(application\/pdf|image\/(png|jpeg|webp|gif)|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel|text\/csv)$/.test(mime)) return { ok: false, erro: 'Tipo de arquivo não aceito (' + mime + ').' };
  var bytes = Utilities.base64Decode(b.b64);
  if (bytes.length > 25 * 1024 * 1024) return { ok: false, erro: 'Arquivo maior que 25 MB.' };
  var nome = String(b.nome || 'arquivo').replace(/[\\/:*?"<>|]/g, '-').slice(0, 150);
  var f = pasta_().createFile(Utilities.newBlob(bytes, mime, nome));
  f.setDescription('Enviado por ' + quem + ' em ' + agora_());
  return { ok: true, id: f.getId(), tamanho: bytes.length };
}
function arquivoDaPasta_(id) {
  var f = DriveApp.getFileById(String(id)), pid = pasta_().getId(), it = f.getParents();
  while (it.hasNext()) if (it.next().getId() === pid) return f;
  throw new Error('Arquivo fora da pasta do app.');
}
function arquivoBaixar_(id) {
  var f = arquivoDaPasta_(id), bl = f.getBlob();
  return { ok: true, nome: f.getName(), mime: bl.getContentType(), b64: Utilities.base64Encode(bl.getBytes()) };
}
function arquivoApagar_(id, quem) { var f = arquivoDaPasta_(id); f.setTrashed(true); log_(quem, 'arquivoApagar', f.getName()); return { ok: true }; }

/* ---------- Teams (Power Automate: "Quando uma solicitação de webhook do Teams for recebida") ---------- */
function teamsConfig_(b, quem) {
  var pr = PropertiesService.getScriptProperties();
  ['grupo', 'eu'].forEach(function (k) {
    var v = b[k]; if (v == null || v === '') return;
    if (v === 'APAGAR') { pr.deleteProperty(k === 'grupo' ? 'TEAMS_GRUPO' : 'TEAMS_EU'); return; }
    if (!/^https:\/\/[^\s]+$/.test(v)) throw new Error('Link do webhook inválido.');
    pr.setProperty(k === 'grupo' ? 'TEAMS_GRUPO' : 'TEAMS_EU', v);
  });
  log_(quem, 'teamsConfig', (b.grupo ? 'grupo ' : '') + (b.eu ? 'eu' : ''));
  return { ok: true, grupo: !!pr.getProperty('TEAMS_GRUPO'), eu: !!pr.getProperty('TEAMS_EU') };
}
/** Converte o HTML do resumo em linhas de texto (negrito vira **texto**), para o cartão do Teams. */
function htmlParaLinhas_(html) {
  var s = String(html || '').replace(/\r?\n/g, ' ')
    .replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d)>/gi, '\n\n').replace(/<\/li>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<\s*(b|strong)[^>]*>/gi, '**').replace(/<\/\s*(b|strong)\s*>/gi, '**')
    .replace(/<\s*(i|em)[^>]*>/gi, '_').replace(/<\/\s*(i|em)\s*>/gi, '_')
    .replace(/<pre[^>]*>/gi, '\n').replace(/<\/pre>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return s.split('\n').map(function (l) { return l.replace(/\s+$/, '').replace(/\*\*\s*\*\*/g, ''); });
}
function teams_(b, quem) {
  var pr = PropertiesService.getScriptProperties(), url = pr.getProperty(b.destino === 'eu' ? 'TEAMS_EU' : 'TEAMS_GRUPO');
  if (!url) return { ok: false, erro: 'TEAMS_SEM_WEBHOOK', msg: 'O Teams ainda não foi configurado (Painel › Configurações › Teams).' };
  var linhas = htmlParaLinhas_(b.html), corpo = [], buf = [];
  var solta = function () { if (buf.length) { corpo.push({ type: 'TextBlock', text: buf.join('\n\n'), wrap: true, spacing: 'Small' }); buf = []; } };
  linhas.forEach(function (l) { if (!l.trim()) solta(); else buf.push(l.trim()); }); solta();
  if (corpo.length) { corpo[0].weight = 'Bolder'; corpo[0].size = 'Medium'; }
  var cartao = { type: 'AdaptiveCard', $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', version: '1.4', body: corpo, msteams: { width: 'Full' } };
  var payload = { type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null, content: cartao }],
    titulo: String(b.titulo || ''), texto: linhas.join('\n'), html: String(b.html || ''), destino: b.destino === 'eu' ? 'eu' : 'grupo' };
  var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
  var cod = r.getResponseCode();
  log_(quem, 'teams ' + payload.destino, 'HTTP ' + cod + ' ' + String(b.titulo || '').slice(0, 80));
  if (cod >= 200 && cod < 300) return { ok: true };
  return { ok: false, erro: 'O Teams recusou a mensagem (HTTP ' + cod + '). Confira o fluxo do Power Automate.' };
}
/* ===================== LOGIN ÚNICO 1.0.0 (Postos Pichilau) =====================
 * Mesmo arquivo nos servidores do Parciais, Comanda, Troca de Óleo e Encerrante ARLA.
 * Senhas e sessões ficam na planilha "Parciais de Venda – Controle" (abas LoginSenhas e LoginSessoes).
 * Cada servidor define luPlanilha_() (a planilha do Parciais) e chama luAcao_(pedido, 'app') no doPost.
 * Login = código do colaborador (cadastro do Parciais) ou "admin". Sessão sem prazo: só termina em Sair,
 * ao trocar a senha ou quando o colaborador é desativado.
 * Frentista, caixa e trocador: PIN de 4 números. Líder, gerente, triagem e admin: senha de 6 ou mais.
 */
const LU_VERSAO = '1.0.0';
const LU_ABAS = {
  LoginSenhas: ['Codigo', 'Nome', 'Posto', 'Alg', 'Sal', 'Hash', 'Extra', 'TrocarSenha', 'Erros', 'BloqueadoAte', 'Apelidos', 'AlteradoEm', 'Ativo'],
  LoginSessoes: ['Token', 'Codigo', 'Pessoa', 'Criada', 'UltimoUso', 'App', 'Aparelho']
};
const LU_APELIDO_ATE = '2027-01-10';   // logins antigos (ex.: mauricio) aceitos até esta data
const LU_MAX_ERROS = 5, LU_BLOQUEIO_MIN = 15;

function luAgora_() { return Utilities.formatDate(new Date(), 'America/Recife', 'yyyy-MM-dd HH:mm:ss'); }
function luNorm_(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function luSha_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8); }
function luB64_(s) { return Utilities.base64Encode(luSha_(s)); }
function luHex_(s) { return luSha_(s).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
/** Confere a senha contra um hash. Algoritmos: C (novo/Comanda), T (Troca), P (usuário do Parciais), PA (admin do Parciais). */
function luConfere_(h, senha) {
  if (!h || !h.hash) return false;
  senha = String(senha);
  if (h.alg === 'C') return luB64_(h.sal + '|' + senha) === h.hash;
  if (h.alg === 'T') return luHex_(h.sal + '|' + senha) === h.hash;
  if (h.alg === 'P') return luB64_('parciais|u|' + h.sal + '|' + senha) === h.hash;
  if (h.alg === 'PA') return luB64_('parciais|' + senha) === h.hash;
  return false;
}
function luNovoHash_(senha) { const sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16); return { alg: 'C', sal: sal, hash: luB64_(sal + '|' + senha) }; }

/* ---------- planilha ---------- */
let LU_SS_ = null;
function luSS_() { return LU_SS_ || (LU_SS_ = luPlanilha_()); }
function luAba_(n) {
  const ss = luSS_(); let sh = ss.getSheetByName(n);
  if (!sh) { sh = ss.insertSheet(n); sh.getRange('A:Z').setNumberFormat('@'); sh.getRange(1, 1, 1, LU_ABAS[n].length).setValues([LU_ABAS[n]]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function luLer_(n) {
  const sh = luAba_(n), last = sh.getLastRow(); if (last < 2) return [];
  const cab = LU_ABAS[n], v = sh.getRange(2, 1, last - 1, cab.length).getValues();
  return v.map(function (r, i) { const o = { _l: i + 2 }; cab.forEach(function (c, k) { o[c] = r[k] === null || r[k] === undefined ? '' : String(r[k]); }); return o; });
}
function luGravar_(n, o) {
  const sh = luAba_(n), cab = LU_ABAS[n], row = cab.map(function (c) { return o[c] === undefined || o[c] === null ? '' : String(o[c]); });
  if (o._l) sh.getRange(o._l, 1, 1, cab.length).setValues([row]); else { sh.appendRow(row); o._l = sh.getLastRow(); }
  return o;
}
function luTrava_(f) { const l = LockService.getScriptLock(); l.waitLock(20000); try { return f(); } finally { l.releaseLock(); } }

/* ---------- quem é a pessoa (cadastro do Parciais) ---------- */
function luLinhasParciais_(nome) {
  const sh = luSS_().getSheetByName(nome); if (!sh || sh.getLastRow() < 2) return { cab: [], rows: [] };
  const v = sh.getDataRange().getValues(); return { cab: v[0].map(function (c) { return String(c).trim(); }), rows: v.slice(1) };
}
function luCfgs_() {
  const c = CacheService.getScriptCache(), em = c.get('lu_cfgs');
  if (em) { try { return JSON.parse(em); } catch (e) { } }
  const t = luLinhasParciais_('Config'), o = {};
  t.rows.forEach(function (r) { try { const j = JSON.parse(r[1]); o[String(r[0])] = { nome: j.nome || '', colaboradores: (j.colaboradores || []).map(function (k) { return { cod: String(k.cod || '').trim(), nome: k.nome || '', funcao: k.funcao || '', lider: k.lider || '', ativo: k.ativo !== false }; }), emailCodigos: j.emailCodigos || {}, gerenteEmail: (j.destinos && j.destinos.gerente && j.destinos.gerente.email) || '' }; } catch (e) { } });
  try { const s = JSON.stringify(o); if (s.length < 90000) c.put('lu_cfgs', s, 300); } catch (e) { }
  return o;
}
function luUsuariosParciais_() {
  const t = luLinhasParciais_('Usuarios'), i = function (n) { return t.cab.indexOf(n); };
  return t.rows.map(function (r) { return { usuario: String(r[i('Usuario')] || '').trim(), posto: String(r[i('Posto')] || ''), nome: String(r[i('Nome')] || ''), lider: String(r[i('LiderId')] || ''), papel: String(r[i('Papel')] || 'lider'), ativo: String(r[i('Ativo')]) !== 'NAO', codigo: i('Codigo') >= 0 ? String(r[i('Codigo')] || '').trim() : '' }; });
}
/** Perfil de cada app a partir do papel (Usuarios do Parciais) e da função (colaboradores). */
function luPerfis_(papel, funcao) {
  const f = luNorm_(funcao);
  if (papel === 'admin') return { parciais: 'admin', comanda: 'ADMIN', troca: 'ADMIN', encerrante: 'admin', recolha: 'sim' };
  if (papel === 'auditoria' || papel === 'financeiro') return { parciais: papel, comanda: '', troca: '', encerrante: '', recolha: 'sim' };   // 1.15.0: escritório (login pelo e-mail)
  if (papel === 'gerente' || /gerente/.test(f)) return { parciais: papel === 'gerente' ? 'gerente' : 'pista', comanda: 'GERENTE', troca: 'GERENTE', encerrante: 'gerente', recolha: 'sim' };
  if (papel === 'lider' || /lider|chefe|supervisor|encarregad/.test(f)) return { parciais: papel === 'lider' ? 'lider' : 'pista', comanda: 'LIDER', troca: 'IMPORTACAO', encerrante: 'lider', recolha: 'sim' };
  if (papel === 'triagem' || /triagem/.test(f)) return { parciais: papel === 'triagem' ? 'triagem' : 'pista', comanda: 'CAIXA', troca: 'IMPORTACAO', encerrante: '', recolha: 'sim' };
  if (/caixa/.test(f)) return { parciais: 'pista', comanda: 'CAIXA', troca: 'CAIXA', encerrante: '' };
  if (/troca|lubrific/.test(f)) return { parciais: 'pista', comanda: 'FRENTISTA', troca: 'TROCADOR', encerrante: '' };
  return { parciais: 'pista', comanda: 'FRENTISTA', troca: '', encerrante: '' };
}
/** Devolve a pessoa do código, ou null se não existe/inativa. */
function luPessoa_(codigo) {
  codigo = String(codigo || '').trim().toLowerCase();
  if (!codigo) return null;
  if (codigo === 'admin') return { codigo: 'admin', nome: 'Administrador', posto: '*', funcao: 'Administrador', papel: 'admin', usuario: 'admin', lider: '', admin: true, tipo: 'senha', perfis: luPerfis_('admin', '') };
  const cfgs = luCfgs_(); let col = null, posto = '';
  Object.keys(cfgs).forEach(function (p) { cfgs[p].colaboradores.forEach(function (k) { if (!col && k.cod.toLowerCase() === codigo) { col = k; posto = p; } }); });
  const us = luUsuariosParciais_().filter(function (u) { return u.codigo.toLowerCase() === codigo; })[0] || null;
  if (col && !col.ativo && !(us && us.ativo)) return null;
  if (!col && !(us && us.ativo)) return null;
  const papel = us && us.ativo ? us.papel : '';
  const funcao = col ? col.funcao : (papel === 'gerente' ? 'Gerente' : papel === 'triagem' ? 'Triagem' : papel === 'auditoria' ? 'Auditoria' : papel === 'financeiro' ? 'Financeiro' : 'Líder');
  const p = {
    codigo: col ? col.cod : us.codigo, nome: (col && col.nome) || (us && us.nome) || codigo, posto: posto || (us && us.posto) || '',
    funcao: funcao, papel: papel, usuario: papel ? us.usuario : '', lider: (us && papel ? us.lider : '') || (col ? col.lider : ''), admin: false
  };
  p.perfis = luPerfis_(papel, funcao);
  p.tipo = /^(gerente|lider|triagem|auditoria|financeiro)$/.test(papel) || /^(GERENTE|LIDER)$/.test(p.perfis.comanda) || /@/.test(p.codigo) ? 'senha' : 'pin';
  return p;
}
function luRegraSenha_(tipo, nova) {
  nova = String(nova || '');
  if (tipo === 'pin') { if (!/^\d{4}$/.test(nova)) return 'O PIN tem 4 números.'; if (/^(\d)\1{3}$|^1234$|^4321$|^0123$/.test(nova)) return 'PIN fácil demais. Escolha outro.'; return ''; }
  return nova.length < 6 ? 'A senha precisa ter 6 caracteres ou mais.' : '';
}

/* ---------- senhas ---------- */
function luLinhaSenha_(codigo, comApelido) {
  codigo = String(codigo || '').trim().toLowerCase();
  const l = luLer_('LoginSenhas');
  let r = l.filter(function (x) { return x.Codigo.toLowerCase() === codigo; })[0];
  if (!r && comApelido && luAgora_().slice(0, 10) <= LU_APELIDO_ATE) r = l.filter(function (x) { return x.Apelidos && x.Apelidos.toLowerCase().split(',').map(function (s) { return s.trim(); }).indexOf(codigo) >= 0; })[0];
  return r || null;
}
function luCandidatos_(r) {
  const c = []; if (r.Hash) c.push({ alg: r.Alg || 'C', sal: r.Sal, hash: r.Hash });
  try { (JSON.parse(r.Extra || '[]') || []).forEach(function (h) { c.push(h); }); } catch (e) { }
  return c;
}
function luDefinirHash_(r, senha, trocar) {
  const h = luNovoHash_(senha); r.Alg = h.alg; r.Sal = h.sal; r.Hash = h.hash; r.Extra = ''; r.TrocarSenha = trocar ? 'SIM' : 'NAO'; r.Erros = '0'; r.BloqueadoAte = ''; r.AlteradoEm = luAgora_();
}
function luMascara_(e) { const m = String(e || '').match(/^(.{2})(.*)(@.*)$/); return m ? m[1] + '***' + m[3] : ''; }

/* ---------- sessões ---------- */
function luCriarSessao_(p, app, aparelho) {
  const tok = 'U' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  const ag = luAgora_();
  luGravar_('LoginSessoes', { Token: tok, Codigo: p.codigo, Pessoa: JSON.stringify(p), Criada: ag, UltimoUso: ag, App: app || '', Aparelho: String(aparelho || '').slice(0, 120) });
  return tok;
}
/** Pessoa da sessão (ou null). Guarda 5 min no cache deste servidor. */
function luSessao_(tok) {
  tok = String(tok || '');
  if (!/^U[0-9a-f]{40}$/.test(tok)) return null;
  const c = CacheService.getScriptCache(), k = 'lus_' + tok, em = c.get(k);
  if (em) { try { return JSON.parse(em); } catch (e) { } }
  const sh = luAba_('LoginSessoes'), f = sh.getRange('A:A').createTextFinder(tok).matchEntireCell(true).findNext();
  if (!f) return null;
  const row = sh.getRange(f.getRow(), 1, 1, LU_ABAS.LoginSessoes.length).getValues()[0];
  let p = null; try { p = JSON.parse(String(row[2])); } catch (e) { return null; }
  const ag = luAgora_();
  if (String(row[4]).slice(0, 10) !== ag.slice(0, 10)) { try { sh.getRange(f.getRow(), 5).setValue(ag); } catch (e) { } }
  try { c.put(k, JSON.stringify(p), 300); } catch (e) { }
  return p;
}
function luApagarSessoes_(filtro) {
  const sh = luAba_('LoginSessoes'), l = luLer_('LoginSessoes').filter(filtro).map(function (x) { return x._l; }).sort(function (a, b) { return b - a; });
  l.forEach(function (n) { sh.deleteRow(n); });
  return l.length;
}
/** Encerra as sessões de quem foi desativado no Parciais (o Parciais chama ao salvar o cadastro). */
function luLimparInativos_() {
  CacheService.getScriptCache().remove('lu_cfgs');
  const vistos = {};
  return luApagarSessoes_(function (s) { if (s.Codigo === 'admin') return false; if (!(s.Codigo in vistos)) vistos[s.Codigo] = !!luPessoa_(s.Codigo); return !vistos[s.Codigo]; });
}

/* ---------- ações (sem login, exceto as marcadas) ---------- */
function luAcao_(b, app) {
  const A = String(b.action || b.acao || '');
  if (A.indexOf('lu') !== 0) return null;
  try {
    if (A === 'luLogin') return luLogin_(b, app);
    if (A === 'luPedirCodigo') return luPedirCodigo_(b);
    if (A === 'luRedefinir') return luRedefinir_(b, app);
    const p = luSessao_(b.tok);
    if (!p) return { erro: 'SESSAO', msg: 'Sua sessão terminou. Entre de novo.' };
    if (A === 'luSessao') return { ok: true, pessoa: p };
    if (A === 'luSair') { luTrava_(function () { luApagarSessoes_(function (s) { return s.Token === b.tok; }); }); CacheService.getScriptCache().remove('lus_' + b.tok); return { ok: true }; }
    if (A === 'luTrocar') return luTrocar_(p, b);
    if (A === 'luDefinir') return luDefinir_(p, b);
    if (A === 'luSituacao') return luSituacao_(p, b);
    return { erro: 'Ação desconhecida: ' + A };
  } catch (e) { return { erro: 'Erro no login: ' + String(e && e.message || e).slice(0, 150) }; }
}
function luLogin_(b, app) {
  const cod0 = String(b.codigo || '').trim().toLowerCase(), senha = String(b.senha || '');
  if (!cod0 || !senha) return { erro: 'Digite o código e a senha.' };
  return luTrava_(function () {
    let r = luLinhaSenha_(cod0, true);
    const codigo = r ? r.Codigo.toLowerCase() : cod0, apelido = r && codigo !== cod0;
    const p = luPessoa_(codigo);
    if (!p) return { erro: 'Código não encontrado ou inativo no cadastro do Parciais. Fale com o gerente.' };
    if (r && r.Ativo === 'NAO') return { erro: 'Acesso bloqueado. Fale com o gerente.' };
    const cands = r ? luCandidatos_(r) : [];
    if (!cands.length) return { erro: 'PRIMEIRO_ACESSO', msg: 'Primeiro acesso: toque em "Primeiro acesso / esqueci" para criar ' + (p.tipo === 'pin' ? 'seu PIN.' : 'sua senha.'), tipo: p.tipo, codigo: p.codigo };
    const ag = luAgora_();
    if (r.BloqueadoAte && r.BloqueadoAte > ag) return { erro: 'Muitas tentativas erradas. Tente de novo às ' + r.BloqueadoAte.slice(11, 16) + ' ou peça ao gerente uma senha nova.' };
    const ok = cands.filter(function (h) { return luConfere_(h, senha); })[0];
    if (!ok) {
      r.Erros = String((+r.Erros || 0) + 1);
      if (+r.Erros >= LU_MAX_ERROS) { r.BloqueadoAte = Utilities.formatDate(new Date(Date.now() + LU_BLOQUEIO_MIN * 60000), 'America/Recife', 'yyyy-MM-dd HH:mm:ss'); r.Erros = '0'; }
      luGravar_('LoginSenhas', r);
      return { erro: r.BloqueadoAte > ag ? 'Muitas tentativas erradas. Bloqueado por ' + LU_BLOQUEIO_MIN + ' minutos.' : 'Código ou senha incorretos.' };
    }
    if (ok.alg !== 'C' || r.Extra) { r.Alg = 'C'; r.Sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16); r.Hash = luB64_(r.Sal + '|' + senha); r.Extra = ''; }
    r.Erros = '0'; r.BloqueadoAte = ''; r.Nome = p.nome; r.Posto = p.posto;
    luGravar_('LoginSenhas', r);
    const tok = luCriarSessao_(p, app, b.aparelho);
    return { ok: true, tok: tok, pessoa: p, trocar: r.TrocarSenha === 'SIM', apelido: apelido ? p.codigo : '' };
  });
}
function luDestinoCodigo_(p) {
  if (p.admin) return 'apoio.escada@pichilau.com.br';
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.codigo))) return String(p.codigo);   // 1.15.0: login do escritório = o próprio e-mail recebe o código
  const c = luCfgs_()[p.posto] || {}, e = c.emailCodigos || {};
  return String(e[p.tipo] || e.senha || c.gerenteEmail || 'apoio.escada@pichilau.com.br').split(/[;,\s]+/).filter(function (x) { return /@/.test(x); })[0] || 'apoio.escada@pichilau.com.br';
}
function luPedirCodigo_(b) {
  const r0 = luLinhaSenha_(b.codigo, true), codigo = r0 ? r0.Codigo : String(b.codigo || '').trim().toLowerCase();
  const p = luPessoa_(codigo);
  if (!p) return { erro: 'Código não encontrado ou inativo no cadastro do Parciais. Fale com o gerente.' };
  const c = CacheService.getScriptCache();
  if (c.get('lucw_' + p.codigo)) return { erro: 'Já enviei um código há pouco. Espere 1 minuto.' };
  const cod = String(Math.floor(100000 + Math.random() * 900000)), para = luDestinoCodigo_(p);
  c.put('luc_' + p.codigo, JSON.stringify({ h: luB64_('cod|' + cod), t: 0 }), 15 * 60); c.put('lucw_' + p.codigo, '1', 60);
  MailApp.sendEmail({ to: para, subject: 'Código de acesso de ' + p.nome + ' (' + p.codigo + '): ' + cod,
    htmlBody: '<p>Código para criar ou trocar ' + (p.tipo === 'pin' ? 'o PIN' : 'a senha') + ' de <b>' + p.nome + '</b> (código ' + p.codigo + ') nos apps do posto:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">' + cod + '</p><p>Vale 15 minutos. Entregue só para a própria pessoa. Se ninguém pediu, ignore.</p>' });
  return { ok: true, msg: 'Código enviado para ' + luMascara_(para) + ' (vale 15 minutos). Peça o código a quem recebe esse e-mail.', tipo: p.tipo, codigo: p.codigo };
}
function luRedefinir_(b, app) {
  const r0 = luLinhaSenha_(b.codigo, true), codigo = r0 ? r0.Codigo : String(b.codigo || '').trim().toLowerCase();
  const p = luPessoa_(codigo); if (!p) return { erro: 'Código não encontrado.' };
  const c = CacheService.getScriptCache(), k = 'luc_' + p.codigo; let j = null; try { j = JSON.parse(c.get(k) || 'null'); } catch (e) { }
  if (!j) return { erro: 'Código vencido ou não pedido. Peça outro.' };
  if (luB64_('cod|' + String(b.cod || '').replace(/\D/g, '')) !== j.h) { j.t++; if (j.t >= 5) c.remove(k); else c.put(k, JSON.stringify(j), 15 * 60); return { erro: j.t >= 5 ? 'Muitas tentativas. Peça outro código.' : 'Código incorreto.' }; }
  const regra = luRegraSenha_(p.tipo, b.nova); if (regra) return { erro: regra };
  c.remove(k);
  return luTrava_(function () {
    const r = luLinhaSenha_(p.codigo, false) || { Codigo: p.codigo, Ativo: 'SIM', Apelidos: '' };
    r.Nome = p.nome; r.Posto = p.posto; luDefinirHash_(r, b.nova, false); luGravar_('LoginSenhas', r);
    luApagarSessoes_(function (s) { return s.Codigo.toLowerCase() === p.codigo.toLowerCase(); });
    return { ok: true, tok: luCriarSessao_(p, app, b.aparelho), pessoa: p, trocar: false };
  });
}
function luTrocar_(p, b) {
  const regra = luRegraSenha_(p.tipo, b.nova); if (regra) return { erro: regra };
  return luTrava_(function () {
    const r = luLinhaSenha_(p.codigo, false);
    if (!r) return { erro: 'Cadastro de senha não encontrado.' };
    if (r.TrocarSenha !== 'SIM' && !luCandidatos_(r).some(function (h) { return luConfere_(h, b.atual); })) return { erro: 'Senha atual incorreta.' };
    luDefinirHash_(r, b.nova, false); luGravar_('LoginSenhas', r);
    luApagarSessoes_(function (s) { return s.Codigo.toLowerCase() === p.codigo.toLowerCase() && s.Token !== b.tok; });
    return { ok: true };
  });
}
/** Gerente (do posto) ou admin define uma senha/PIN provisório; a pessoa troca no próximo acesso. */
function luDefinir_(eu, b) {
  if (!(eu.admin || eu.papel === 'gerente' || eu.perfis.comanda === 'GERENTE')) return { erro: 'Só o gerente ou o administrador pode fazer isso.' };
  const p = luPessoa_(b.codigo); if (!p) return { erro: 'Código não encontrado ou inativo.' };
  if (!eu.admin && (p.admin || p.posto !== eu.posto)) return { erro: 'Esse colaborador é de outro posto.' };
  if (b.bloquear !== undefined) return luTrava_(function () { const r = luLinhaSenha_(p.codigo, false) || { Codigo: p.codigo, Nome: p.nome, Posto: p.posto }; r.Ativo = b.bloquear ? 'NAO' : 'SIM'; luGravar_('LoginSenhas', r); if (b.bloquear) luApagarSessoes_(function (s) { return s.Codigo === p.codigo; }); return { ok: true }; });
  const regra = luRegraSenha_(p.tipo, b.nova); if (regra) return { erro: regra };
  return luTrava_(function () {
    const r = luLinhaSenha_(p.codigo, false) || { Codigo: p.codigo, Ativo: 'SIM', Apelidos: '' };
    r.Nome = p.nome; r.Posto = p.posto; luDefinirHash_(r, b.nova, true); luGravar_('LoginSenhas', r);
    luApagarSessoes_(function (s) { return s.Codigo === p.codigo; });
    return { ok: true, msg: (p.tipo === 'pin' ? 'PIN' : 'Senha') + ' provisório definido para ' + p.nome + '. Ele troca no próximo acesso.' };
  });
}
/** Lista de quem tem senha, quem falta fazer o primeiro acesso e quem está bloqueado (gerente/admin). */
function luSituacao_(eu, b) {
  if (!(eu.admin || eu.papel === 'gerente' || eu.perfis.comanda === 'GERENTE')) return { erro: 'Só o gerente ou o administrador.' };
  const posto = eu.admin ? String(b.posto || '') : eu.posto, senhas = {};
  luLer_('LoginSenhas').forEach(function (r) { senhas[r.Codigo.toLowerCase()] = r; });
  const cfg = luCfgs_()[posto] || { colaboradores: [] }, l = [];
  const add = function (cod, nome) { const p = luPessoa_(cod); if (!p) return; const r = senhas[String(cod).toLowerCase()]; l.push({ codigo: p.codigo, nome: nome || p.nome, funcao: p.funcao, tipo: p.tipo, temSenha: !!(r && (r.Hash || r.Extra)), provisoria: !!(r && r.TrocarSenha === 'SIM'), bloqueado: !!(r && r.Ativo === 'NAO') }); };
  cfg.colaboradores.filter(function (k) { return k.ativo && k.cod; }).forEach(function (k) { add(k.cod, k.nome); });
  luUsuariosParciais_().filter(function (u) { return u.ativo && u.codigo && u.posto === posto && !l.some(function (x) { return x.codigo === u.codigo; }); }).forEach(function (u) { add(u.codigo, u.nome); });
  return { ok: true, lista: l };
}

/* ---------- 1.1.0: robô do Forms (DP002) ----------
 * O app grava um pedido na coleção fq (aba FormsFila) com as respostas e os ids das fichas.
 * O robô (C:\RoboFechamento no DP002) pergunta a cada 30 s, preenche e envia o Forms no Chrome dele
 * e devolve o resultado. Acesso do robô: chave gerada pelo gerente no app (só o resumo SHA-256 fica aqui). */
/** Gerente gera um código de 6 números (15 min); o INSTALAR do robô troca o código pela chave do robô. */
function roboCodigo_(quem) {
  var c = String(100000 + Math.floor(Math.random() * 900000));
  PropertiesService.getScriptProperties().setProperty('ROBO_COD', luHex_('cod|' + c) + '|' + (Date.now() + 15 * 60000));
  log_(quem, 'roboCodigo', 'código de instalação do robô do Forms'); return { ok: true, codigo: c, validoMin: 15 };
}
function roboParear_(b) {
  var pr = PropertiesService.getScriptProperties(), v = String(pr.getProperty('ROBO_COD') || '').split('|');
  if (!v[0] || Date.now() > Number(v[1] || 0) || luHex_('cod|' + String(b.codigo || '').replace(/\D/g, '')) !== v[0]) return { ok: false, erro: 'Código inválido ou vencido. Gere outro no app (Configurações › Robô do Forms).' };
  var k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  pr.setProperty('ROBO_CHAVE_H', luHex_('robo|' + k)); pr.deleteProperty('ROBO_COD');
  log_('ROBÔ FORMS (' + String(b.pc || '').slice(0, 30) + ')', 'roboParear', 'robô instalado'); return { ok: true, chave: k };
}
function roboOk_(k) {
  var h = PropertiesService.getScriptProperties().getProperty('ROBO_CHAVE_H') || '';
  if (!h || !k) return false; var x = luHex_('robo|' + String(k)); if (x.length !== h.length) return false;
  var d = 0; for (var i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ h.charCodeAt(i); return d === 0;
}
function robo_(b) {
  if (b.acao === 'parear') return roboParear_(b);
  if (!roboOk_(b.chave)) return { ok: false, erro: 'CHAVE', msg: 'Chave do robô inválida. Gere outra no app (Configurações › Robô do Forms).' };
  var pr = PropertiesService.getScriptProperties(); pr.setProperty('ROBO_VISTO', agora_()); if (b.versao) pr.setProperty('ROBO_VERSAO', String(b.versao).slice(0, 20));
  var quem = 'ROBÔ FORMS (' + String(b.pc || 'DP002').slice(0, 30) + ')';
  if (b.acao === 'fila') {
    var L = [];
    lerAba_('fq').forEach(function (r) { if (!r[0]) return; var d = null; try { d = JSON.parse(r[2]); } catch (e) { return; }
      if (d && (d.status === 'PENDENTE' || (d.status === 'ENVIANDO' && String(d.pego_em || '') < Utilities.formatDate(new Date(Date.now() - 20 * 60000), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss")))) L.push({ id: String(r[0]), data: d }); });
    return { ok: true, pedidos: L.slice(0, 3) };
  }
  if (b.acao === 'pegar' || b.acao === 'resultado') {
    var id = String(b.id || ''), atual = null;
    lerAba_('fq').forEach(function (r) { if (String(r[0]) === id) { try { atual = JSON.parse(r[2]); } catch (e) { } } });
    if (!atual) return { ok: false, erro: 'Pedido não encontrado.' };
    if (b.acao === 'pegar') { if (atual.status === 'ENVIADO') return { ok: false, erro: 'Já enviado.' }; atual.status = 'ENVIANDO'; atual.pego_em = agora_(); atual.robo = quem; atual.passo = 'abrindo o Forms'; }
    else {
      atual.status = b.ok ? 'ENVIADO' : (b.status === 'CONFERIR' ? 'CONFERIR' : 'ERRO'); atual.msg = String(b.msg || '').slice(0, 1500); atual.fim_em = agora_(); atual.passo = '';
      if (b.respostas) atual.respostas_enviadas = b.respostas;
      if (b.print) atual.print = String(b.print).slice(0, 100);
      if (b.ok) { atual.enviado_em = agora_(); marcarFormsDias_(Object.assign({ id: id }, atual), quem); }
    }
    salvar_([{ col: 'fq', id: id, data: atual }], quem, false);
    return { ok: true, pedido: atual };
  }
  if (b.acao === 'passo') {
    var id2 = String(b.id || ''), at2 = null; lerAba_('fq').forEach(function (r) { if (String(r[0]) === id2) { try { at2 = JSON.parse(r[2]); } catch (e) { } } });
    if (!at2) return { ok: false }; at2.passo = String(b.passo || '').slice(0, 200); salvar_([{ col: 'fq', id: id2, data: at2 }], quem, false); return { ok: true };
  }
  if (b.acao === 'arquivo') return arquivoBaixar_(b.id);
  if (b.acao === 'print') return arquivoEnviar_({ b64: b.b64, mime: 'image/png', nome: String(b.nome || 'print-forms.png') }, quem);
  if (b.acao === 'ping') return { ok: true, versao: VERSAO, hora: agora_() };
  return { ok: false, erro: 'Ação do robô desconhecida.' };
}
/** Forms enviado: marca forms_em no dia do envio e nos dias do período (junto). */
function marcarFormsDias_(ped, quem) {
  var dias = (ped.periodo && ped.periodo.length ? ped.periodo : [ped.dia]).filter(Boolean), ops = [], quando = Utilities.formatDate(new Date(), 'America/Recife', 'dd/MM HH:mm');
  var atuais = {}; lerAba_('dia').forEach(function (r) { if (dias.indexOf(String(r[0])) >= 0) { try { atuais[String(r[0])] = JSON.parse(r[2]); } catch (e) { } } });
  dias.forEach(function (d) { var o = atuais[d] || { data: d }; if (o.forms_em && d !== ped.dia) return;
    o.forms_em = quando + (d === ped.dia ? ' (robô)' : ' (junto com ' + String(ped.dia).slice(8, 10) + '/' + String(ped.dia).slice(5, 7) + ')'); if (d !== ped.dia) o.enviado_junto = ped.dia; o.forms_pedido = ped.id || ''; ops.push({ col: 'dia', id: d, data: o }); });
  if (ops.length) salvar_(ops, quem, false);
}
