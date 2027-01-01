/* =====================================================================
 * Conferência de Caixas (antes "Fechamento de Caixa") – Servidor (Google Apps Script) – Postos Pichilau
 * Versão 1.5.0 – 26/12/2026 (PDV: meta do dia e do mês lidas do Parciais, recados do gerente, senha no envio, recursos ligados em cfg/pdv.fl)
 * 1.4.0 (PDV: PDF do computador do caixa entregue ao dono do turno, operador só consulta depois de 10 min, ajuste até 08:00)
 * 1.3.0 (PDV Fechamento: app dos operadores de caixa, aba PdvFechamentos, ações pdv*)
 * 1.2.0 (relatórios de troco e fichas de banho: aba Relatorios, só gerente/quem gerencia/liberados)
 * Planilha "Fechamento de Caixa – Controle" (conta apoio.escadabr): uma aba por tipo de registro.
 * Cada linha guarda um registro do app em JSON (coluna Dados), com versão, data/hora e quem gravou.
 * Fichas (PDF/fotos) ficam na pasta do Drive "Fechamento de Caixa – Fichas".
 * Teams: avisos por webhook do Power Automate (Propriedades do script TEAMS_GRUPO e TEAMS_EU;
 * colados pelo gerente no app em Painel › Configurações; o link não volta para a tela).
 * Login: login único (código do colaborador do Parciais). Só entra quem está na aba Acessos (e o admin).
 * Níveis: VER (só olha), EDITAR (lança e envia), GERENCIAR (também Configurações, Teams e quem tem acesso).
 * ===================================================================== */
var VERSAO = '1.15.0';   // 01/01/2027: 1.15.0 conversa dentro do fechamento (pdvConversa, conversaPdv), o operador continua vendo os ajustes que mandou, conferência item por item ao concluir pelo caixa, hora certa das vendas do dia e fichas do Banho pelo código do funcionário; sessão vence sem uso (Parciais › Recursos). Antes: 29/12/2026: 1.14.0 o operador vê a quantidade de fichas do app do Banho, só do próprio turno (pdvBanho); preenchimento guardado sozinho (pdvGuarda sem id), gerente conclui o envio pelo caixa (concluirPdv), despesa só com a foto e prazo contado da assinatura. Antes: 29/12/2026: 1.13.0 substituto nas férias (da lista ou de outra filial). Antes: 29/12/2026: 1.12.2 fechamento de dia anterior separado do caixa aberto (lançamento retroativo), registro de acessos (aba AcessosPdv), ranking dos caixas por quantidade e hora da última atualização das vendas. Antes: 29/12/2026: 1.12.1 meta do dia de quem já bateu o mês (igual ao Parciais 2.69.0) e escala que começa no meio do mês. Antes: 29/12/2026: 1.12.0 fichas de banho do fechamento conferidas com o EVO; fechamento de dia já enviado no Forms fica só como registro (so_registro) e o print lançado sempre vale mais que o PDF do operador. Antes: 28/12/2026: 1.10.0 tela Fechamentos: José e gerente conferem item por item e devolvem (conferirPdv); fechamentos antigos por período (historicoPdv). Antes: 28/12/2026: 1.9.0 acesso ao PDV pela central de usuários do Parciais. Antes: 28/12/2026: 1.8.0 despesa lançada durante o turno, continuar o fechamento em outro aparelho, quem tem fechamento para terminar e computador habitual // 28/12/2026: 1.7.0 sangria para o cofre e suprimento do cofre lançados pelo operador (aba Cofre) // 26/12/2026: 1.6.0 agenda do Outlook nos lembretes (link ICS publicado, guardado nas Propriedades)
var COLS = { cfg: 'Config', mov: 'Lancamentos', aj: 'Ajustes', dia: 'Dias', anx: 'Fichas', ff: 'FundoFixo', ffd: 'FundoFixoDespesas',
  razao: 'Razao', rzh: 'RazaoHistorico', rzarq: 'RazaoArquivos', fq: 'FormsFila', rel: 'Relatorios', pdv: 'PdvFechamentos', rec: 'Recados', som: 'Somas', cof: 'Cofre' };
var PDV_DIAS = 45;   // o app do gerente recebe os fechamentos dos operadores dos últimos 45 dias (e os que ainda não foram conferidos)
var CAB = ['Id', 'Data', 'Dados', 'Versao', 'AtualizadoEm', 'Por'];
var ABA_APAGADOS = 'Apagados', CAB_APAGADOS = ['Colecao', 'Id', 'ApagadoEm', 'Por', 'DadosAntes'];
var ABA_LOG = 'Log';
var ABA_ACESSOS = 'Acessos', CAB_ACESSOS = ['Codigo', 'Nome', 'Nivel', 'AlteradoEm', 'Por'];
var ACESSO_INICIAL = [['3106', 'JOSE MAGNO', 'GERENCIAR']];   // gravado na 1ª vez que roda configurar()

/* 1.15.0: dentro de uma mesma chamada cada aba é lida uma vez só (antes, anexar um fechamento relia a planilha várias vezes). Gravou ou pegou a trava: lê de novo. */
var SSM_ = null, LM_ = {};
function reler_() { LM_ = {}; }
function SS_() { return SSM_ || (SSM_ = SSa_()); }
function SSa_() {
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
  if (p.externo) return subDe_(p) ? 'SUBSTITUTO' : '';
  var c = String(p.codigo).toLowerCase(), a = lerAcessos_().filter(function (x) { return x.codigo.toLowerCase() === c; })[0];
  if (a && a.nivel === 'GERENCIAR') return a.nivel;
  if (subDe_(p)) return 'SUBSTITUTO';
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
function relPode_(p, nv) { if (!p) return false; if (nv === 'SUBSTITUTO') { var sb = subDe_(p); return !!sb && sb.menus.indexOf('relatorios') >= 0; } if (p.admin || nv === 'GERENCIAR' || ehGerente_(p) || ehLiderCaixa_(p)) return true; var c = String(p.codigo).toLowerCase(); return relCodigos_().some(function (x) { return x.toLowerCase() === c; }); }
function relAcessos_(b, quem) {
  var pr = PropertiesService.getScriptProperties();
  if (b.codigos != null) { var l = String(b.codigos).split(/[,;\s]+/).filter(String).map(function (x) { return x.trim(); }); pr.setProperty('REL_CODIGOS', l.join(',')); log_(quem, 'relAcessos', l.join(',')); }
  return { ok: true, codigos: relCodigos_() };
}
/* 1.2.0: vendas canceladas – o gerente/admin define, por grupo (caixa, líder, frentista, trocador), se vê: nao | proprio | todos */
var REL_GRUPOS = ['caixa', 'lider', 'frentista', 'trocador'];
function grupoDe_(p) { var pf = (p && p.perfis) || {}, cm = (p && p.base) || pf.comanda; if (cm === 'LIDER') return 'lider'; if (cm === 'CAIXA') return 'caixa'; if ((p && p.baseT !== undefined ? p.baseT : pf.troca) === 'TROCADOR') return 'trocador'; return 'frentista'; }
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
  (b.so === 'opnf' ? ['banhoOpnf'] : ['banhoEconomia', 'banhoOpnf']).forEach(function (ac) { try { var r = UrlFetchApp.fetch(u, { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ action: ac, tok: b.tok, posto: String(b.posto || '16'), de: String(b.de || ''), ate: String(b.ate || '') }), muteHttpExceptions: true, followRedirects: true });
    var j = JSON.parse(r.getContentText()); if (j && j.r && typeof j.r === 'object' && !('erro' in j)) j = j.r; if (j && j.erro) out[ac] = { erro: j.msg || j.erro }; else out[ac] = j; } catch (e) { out[ac] = { erro: 'O Parciais não respondeu.' }; } });
  return out; }
function codigosGerentes_() { try { return luUsuariosParciais_().filter(function (u) { return u.ativo && u.papel === 'gerente' && u.codigo; }).map(function (u) { return u.codigo; }); } catch (e) { return []; } }
/* ---------- 1.13.0: SUBSTITUTO (férias). Quem gerencia escolhe um usuário da lista ou cria nome, login e senha para pessoa de outra filial.
 * Vale só entre as datas e só neste app. Fica na propriedade SUBST (fora da aba Acessos, que a Central de usuários regrava). A senha guardada é só o hash e nunca volta para a tela.
 * A sessão do login de fora é própria (começa com S): os outros apps não a aceitam. ---------- */
var SUB_MENUS = ['painel', 'fechamentos', 'caixas', 'numerario', 'extrato', 'ajustes', 'envio', 'fundo', 'razao', 'relatorios'], SUB_MAX = 8, SUB_MAIS = ['excluir', 'formas', 'recados'];   // SUB_MAIS: só com a permissão marcada, seja qual for a função da pessoa
function subTem_(s, k) { return !!s && (s.mais || []).indexOf(k) >= 0; }
function subLer_() { var o = null; try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty('SUBST') || 'null'); } catch (e) { } o = o || {}; return { on: o.on !== false, lista: Array.isArray(o.lista) ? o.lista : [] }; }
function subGravar_(o) { PropertiesService.getScriptProperties().setProperty('SUBST', JSON.stringify(o)); }
function subHoje_() { return agora_().slice(0, 10); }
function subSit_(x) { var h = subHoje_(); return x.fim ? 'ENCERRADO' : h < x.de ? 'AGUARDANDO' : h > x.ate ? 'TERMINOU' : 'ATIVO'; }
/** substituto valendo hoje para esta pessoa (ou null) */
function subDe_(p) { if (!p) return null; var o = subLer_(); if (!o.on) return null; var c = String(p.codigo).toLowerCase(); return o.lista.filter(function (x) { return !!x.ext === !!p.externo && x.cod.toLowerCase() === c && subSit_(x) === 'ATIVO'; })[0] || null; }
function subPessoa_(x) { return { codigo: x.cod, nome: x.nome, posto: '', funcao: 'Substituto (outra filial)', papel: '', usuario: '', lider: '', admin: false, externo: true, tipo: 'senha', apps: { pdv: '' }, perfis: { parciais: '', comanda: '', troca: '', encerrante: '' } }; }
function subExt_(o, cod) { cod = String(cod || '').trim().toLowerCase(); return o.lista.filter(function (x) { return x.ext && !x.fim && x.cod === cod; })[0] || null; }
function sessao_(tok) {
  tok = String(tok || ''); if (!/^S[0-9a-f]{40}$/.test(tok)) return luSessao_(tok);
  var o = subLer_(); if (!o.on) return null; var h = luB64_(tok);
  var x = o.lista.filter(function (y) { return y.ext && subSit_(y) === 'ATIVO' && (y.ses || []).some(function (s) { return s.h === h; }); })[0];
  if (!x) return null; var p = subPessoa_(x); if (x.troca) p.trocar = true; return p;
}
/** login, sessão e troca de senha de quem é de outra filial. Devolve null quando não é com ele (segue no login único). */
function subAcao_(b) {
  var A = String(b.action || ''); if (A.indexOf('lu') !== 0) return null;
  if (A === 'luLogin' || A === 'luPedirCodigo' || A === 'luRedefinir') {
    if (!subExt_(subLer_(), b.codigo)) return null;
    if (A !== 'luLogin') return { erro: 'Este login é de substituto. Para trocar a senha, fale com quem cuida da Conferência de Caixas.' };
    return luTrava_(function () {
      var o = subLer_(), x = subExt_(o, b.codigo), ag = agora_(); if (!x) return { erro: 'Código ou senha incorretos.' };
      if (x.bloq && x.bloq > ag) return { erro: 'Muitas tentativas erradas. Tente de novo às ' + x.bloq.slice(11, 16) + '.' };
      if (!luConfere_({ alg: 'C', sal: x.sal, hash: x.hash }, b.senha || '')) {
        x.erros = (x.erros || 0) + 1; var tr = x.erros >= LU_MAX_ERROS;
        if (tr) { x.erros = 0; x.bloq = Utilities.formatDate(new Date(Date.now() + LU_BLOQUEIO_MIN * 60000), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss.SSS"); log_(x.nome + ' (' + x.cod + ')', 'substituto', 'bloqueado por senha errada'); }
        subGravar_(o); return { erro: tr ? 'Muitas tentativas erradas. Bloqueado por ' + LU_BLOQUEIO_MIN + ' minutos.' : 'Código ou senha incorretos.' };
      }
      x.erros = 0; x.bloq = ''; var st = subSit_(x), dm = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); };
      if (!o.on || st !== 'ATIVO') { subGravar_(o); return { erro: !o.on ? 'O acesso de substituto está desligado.' : st === 'AGUARDANDO' ? 'Seu acesso começa em ' + dm(x.de) + '.' : 'Seu acesso terminou em ' + dm(x.ate) + '.' }; }
      var tok = 'S' + luHex_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 40);
      x.ses = (x.ses || []).concat([{ h: luB64_(tok), em: ag.slice(0, 16) }]).slice(-4); x.visto = ag.slice(0, 16); subGravar_(o); log_(x.nome + ' (' + x.cod + ')', 'substituto', 'entrou');
      return { ok: true, tok: tok, pessoa: subPessoa_(x), trocar: !!x.troca, apelido: '' };
    });
  }
  if (!/^S[0-9a-f]{40}$/.test(String(b.tok || ''))) return null;
  var p = sessao_(b.tok);
  if (A === 'luSair') { luTrava_(function () { var o = subLer_(), h = luB64_(String(b.tok)); o.lista.forEach(function (x) { if (x.ses) x.ses = x.ses.filter(function (s) { return s.h !== h; }); }); subGravar_(o); }); return { ok: true }; }
  if (!p) return { erro: 'SESSAO', msg: 'Sua sessão terminou. Entre de novo.' };
  if (A === 'luSessao') return { ok: true, pessoa: p };
  if (A === 'luTrocar') return luTrava_(function () {
    var o = subLer_(), x = subExt_(o, p.codigo), e = subSenhaRuim_(p.codigo, b.nova); if (e) return { erro: e };
    if (!x.troca && !luConfere_({ alg: 'C', sal: x.sal, hash: x.hash }, b.atual || '')) return { erro: 'Senha atual incorreta.' };
    var n = luNovoHash_(String(b.nova)), h = luB64_(String(b.tok)); x.sal = n.sal; x.hash = n.hash; x.troca = false; x.ses = (x.ses || []).filter(function (s) { return s.h === h; }); subGravar_(o); return { ok: true };
  });
  return { erro: 'Este login não faz isso.' };
}
/** fichas do Banho para o substituto: o Parciais só mostra a gerente, auditoria e administrador. Usa uma sessão de leitura (auditoria) criada na hora, que não sai do servidor e é apagada em seguida. */
function subBanho_(b) {
  var po = String(pdvCfg_().posto || '16'), tok = luTrava_(function () { return luCriarSessao_({ codigo: 'conferencia-leitura', nome: 'Conferência de Caixas (leitura)', posto: po, funcao: 'Auditoria', papel: 'auditoria', leitura: 'banho', usuario: '', lider: '', admin: false, tipo: 'senha', perfis: luPerfis_('auditoria', '') }, 'fechamento', 'servidor'); });
  try { return banhoComparar_({ so: b.so, tok: tok, posto: po, de: b.de, ate: b.ate }); }
  finally { try { luTrava_(function () { luApagarSessoes_(function (s) { return s.Token === tok; }); }); } catch (e) { } }
}
function subSenhaRuim_(cod, s) { s = String(s || ''); if (s.length < 6) return 'A senha precisa ter 6 caracteres ou mais.'; if (/^(.)\1+$/.test(s) || '01234567890123456789'.indexOf(s) >= 0 || '98765432109876543210'.indexOf(s) >= 0 || s.toLowerCase() === String(cod).toLowerCase()) return 'Senha fácil demais. Escolha outra.'; return ''; }
function subTela_() {
  var o = subLer_(), us = [], v = {};
  try { var c = luCfgs_()[String(pdvCfg_().posto || '16')]; ((c && c.colaboradores) || []).forEach(function (k) { if (k.ativo && k.cod && !v[k.cod.toLowerCase()]) { v[k.cod.toLowerCase()] = 1; us.push({ codigo: k.cod, nome: k.nome, funcao: k.funcao }); } }); } catch (e) { }
  try { luUsuariosParciais_().forEach(function (u) { if (u.ativo && u.codigo && !v[u.codigo.toLowerCase()] && String(u.posto) === String(pdvCfg_().posto || '16')) { v[u.codigo.toLowerCase()] = 1; us.push({ codigo: u.codigo, nome: u.nome, funcao: u.papel }); } }); } catch (e) { }
  us.sort(function (a, b) { return a.nome < b.nome ? -1 : 1; });
  return { ok: true, on: o.on, usuarios: us, lista: o.lista.map(function (x) { return { id: x.id, ext: !!x.ext, cod: x.cod, nome: x.nome, filial: x.filial || '', de: x.de, ate: x.ate, menus: x.menus, mais: x.mais || [], sit: subSit_(x), visto: x.visto || '', troca: !!x.troca, por: x.por, em: x.em }; }) };
}
function subSalvar_(b, quem) {
  return luTrava_(function () {
    var o = subLer_(), d = b.dado || {}, erro = function (m) { return { ok: false, erro: m }; };
    if (b.op === 'ligar') { o.on = !!b.on; subGravar_(o); log_(quem, 'substituto', o.on ? 'ligado' : 'desligado'); return subTela_(); }
    var x = o.lista.filter(function (y) { return y.id === d.id; })[0];
    if (d.id && !x) return erro('Substituto não encontrado. Atualize a tela.');
    if (b.op === 'encerrar') { if (!x) return erro('Escolha quem encerrar.'); x.fim = agora_(); x.ses = []; delete x.hash; delete x.sal; subGravar_(o); log_(quem, 'substituto', 'encerrou ' + x.cod); return subTela_(); }
    if (x && x.fim) return erro('Este já foi encerrado. Crie outro.');
    if (b.op === 'senha') { if (!x || !x.ext) return erro('Só quem é de outra filial tem senha aqui.'); var e = subSenhaRuim_(x.cod, d.senha); if (e) return erro(e); var n = luNovoHash_(String(d.senha)); x.sal = n.sal; x.hash = n.hash; x.troca = d.troca !== false; x.ses = []; x.erros = 0; x.bloq = ''; subGravar_(o); log_(quem, 'substituto', 'senha nova de ' + x.cod); return subTela_(); }
    var dt = /^\d{4}-\d{2}-\d{2}$/; if (!dt.test(d.de) || !dt.test(d.ate)) return erro('Informe o primeiro e o último dia.');
    if (d.ate < d.de) return erro('O último dia está antes do primeiro.'); if (d.ate < subHoje_()) return erro('O último dia já passou.');
    if ((new Date(d.ate) - new Date(d.de)) / 86400000 > 92) return erro('O período pode ter até 3 meses.');
    var mn = SUB_MENUS.filter(function (m) { return Array.isArray(d.menus) && d.menus.indexOf(m) >= 0; }); if (!mn.length) return erro('Marque pelo menos uma tela.');
    if (!x) {
      x = { id: Utilities.getUuid().slice(0, 8), ext: !!d.ext, por: quem, em: agora_().slice(0, 16) };
      if (x.ext) {
        x.cod = String(d.cod || '').trim().toLowerCase(); x.nome = String(d.nome || '').replace(/[<>]/g, '').trim().slice(0, 60).toUpperCase(); x.filial = String(d.filial || '').replace(/[<>]/g, '').trim().slice(0, 40);
        if (x.nome.length < 3) return erro('Escreva o nome da pessoa.');
        if (!/^(?=.*[a-z])[a-z0-9._@-]{4,40}$/.test(x.cod)) return erro('O login precisa ter de 4 a 40 caracteres, com pelo menos uma letra, sem espaço nem acento. Ex.: tiago.ferias');
        if (x.cod === 'admin' || luPessoa_(x.cod) || luLinhaSenha_(x.cod, true)) return erro('Esse login já existe nos apps do posto. Escolha outro.');
        var es = subSenhaRuim_(x.cod, d.senha); if (es) return erro(es); var h = luNovoHash_(String(d.senha)); x.sal = h.sal; x.hash = h.hash; x.troca = d.troca !== false;
      } else { var pe = luPessoa_(d.cod); if (!pe) return erro('Escolha a pessoa na lista.'); x.cod = pe.codigo; x.nome = pe.nome; }
      if (o.lista.some(function (y) { return !y.fim && !!y.ext === x.ext && y.cod.toLowerCase() === x.cod.toLowerCase() && subSit_(y) !== 'TERMINOU'; })) return erro('Essa pessoa já está como substituta. Edite ou encerre a que existe.');
      if (x.ext) o.lista.forEach(function (y) { if (y.ext && y.cod === x.cod && !y.fim) { y.fim = agora_(); y.ses = []; delete y.hash; delete y.sal; } });
      o.lista.unshift(x);
    }
    x.de = d.de; x.ate = d.ate; x.menus = mn; x.mais = SUB_MAIS.filter(function (m) { return Array.isArray(d.mais) && d.mais.indexOf(m) >= 0; });
    var viva = 0; o.lista = o.lista.filter(function (y) { return !y.fim && subSit_(y) !== 'TERMINOU' || ++viva <= SUB_MAX; });
    if (o.lista.length > SUB_MAX * 2) return erro('Muitos substitutos abertos. Encerre os antigos.');
    subGravar_(o); log_(quem, 'substituto', x.cod + ' de ' + x.de + ' a ' + x.ate + ': ' + mn.concat(x.mais).join(',')); return subTela_();
  });
}
/** o que o substituto gravou no período (para a volta) */
function subResumo_(b) {
  var x = subLer_().lista.filter(function (y) { return y.id === b.id; })[0]; if (!x) return { ok: false, erro: 'Não encontrado.' };
  var q = x.nome + ' (' + x.cod + ')', fim = (x.fim ? x.fim.slice(0, 10) : x.ate) + 'T99', L = [], n = {}, ok = function (em, quem) { em = String(em); return String(quem) === q && em >= x.de && em <= fim; };
  Object.keys(COLS).forEach(function (c) { if (c === 'fq' || c === 'som') return; lerAba_(c).forEach(function (r) { if (!ok(r[4], r[5])) return; n[c] = (n[c] || 0) + 1; var d = {}; try { d = JSON.parse(r[2]); } catch (e) { } L.push({ em: String(r[4]).slice(0, 16), col: c, dia: String(r[1]).slice(0, 10), t: String(d.nome || d.tipo || d.titulo || (d.operador && d.operador.nome) || d.texto || '').slice(0, 80) }); }); });
  var sh = aba_(ABA_APAGADOS, CAB_APAGADOS), u = sh.getLastRow(); if (u > 1) sh.getRange(2, 1, u - 1, 4).getValues().forEach(function (r) { if (ok(r[2], r[3])) { n.apagados = (n.apagados || 0) + 1; L.push({ em: String(r[2]).slice(0, 16), col: String(r[0]), dia: '', t: 'apagou', ap: 1 }); } });
  L.sort(function (a, b) { return a.em < b.em ? 1 : -1; }); return { ok: true, total: L.length, n: n, lista: L.slice(0, 150) };
}
/** o que o substituto pode gravar: null = pode; texto = motivo */
function subNega_(s, ops) {
  var m = function (k) { return s.menus.indexOf(k) >= 0; }, r = '';
  (Array.isArray(ops) ? ops : []).forEach(function (o) {
    if (!o) return; var c = o.col;
    if (c === 'cfg' && !(o.data != null && (o.id === 'lembretes' || o.id === 'verifica' || (o.id === 'geral' && m('fundo')) || (o.id === 'pdv' && subTem_(s, 'formas'))))) r = 'O substituto não muda as configurações.';
    if (c === 'cfg' && o.id === 'pdv' && o.data) { var pc = {}; lerAba_('cfg').forEach(function (x) { if (String(x[0]) === 'pdv') try { pc = JSON.parse(x[2]); } catch (e) { } }); pc.def = o.data.def || pc.def || {}; o.data = pc; }   // da configuração do PDV, só as formas que o caixa confere
    if ((c === 'ff' || c === 'ffd') && !m('fundo')) r = 'O fundo fixo não foi liberado para você.';
    if (/^(razao|rzh|rzarq)$/.test(c) && !m('razao')) r = 'O razão não foi liberado para você.';
    if (c === 'rel' && !m('relatorios')) r = 'Os relatórios não foram liberados para você.';
    if (c === 'cfg' && o.id === 'geral' && o.data) { var g = {}; lerAba_('cfg').forEach(function (x) { if (String(x[0]) === 'geral') try { g = JSON.parse(x[2]); } catch (e) { } }); g.ff_proximo = Math.max(+g.ff_proximo || 1, Math.min((+g.ff_proximo || 1) + 1, +o.data.ff_proximo || 1)); o.data = g; }   // do geral, só o próximo número do fundo fixo
  });
  return r;
}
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
  if (a === 'acessos') return json_({ ok: true, codigos: lerAcessos_().map(function (x) { return x.codigo; }).concat(codigosGerentes_()).concat(subLer_().on ? subLer_().lista.filter(function (x) { return !x.ext && subSit_(x) === 'ATIVO'; }).map(function (x) { return x.cod; }) : []) });   // só os códigos (menu Apps)
  if (a === 'recursos') { var fc = pdvCfg_(); return json_({ ok: true, banhoPergunta: pdvFl_(fc, 'banhoPergunta'), banhoAbre: pdvFl_(fc, 'banhoAbre'), fogBanho: pdvFl_(fc, 'fogBanho'), somar: pdvFl_(fc, 'somar') && pdvFl_(fc, 'banhoSomar') }); }   // o Banho só pergunta o que está ligado
  return json_({ ok: true, app: 'Conferência de Caixas', versao: VERSAO, hora: agora_() });
}

function doPost(e) { LM_ = {}; SSM_ = null;
  try {
    var b = JSON.parse(e.postData.contents);
    if (b.robo) return json_(robo_(b));
    var lu = subAcao_(b) || luAcao_(b, 'fechamento'); if (lu) return json_(lu);
    var p = sessao_(b.tok);
    if (!p) return json_({ ok: false, erro: 'SESSAO', msg: 'Sua sessão terminou. Entre de novo.' });
    if (b.action === 'pdvArquivo' && nivel_(p) === 'SUBSTITUTO' && subTem_(subDe_(p), 'recados')) return json_(pdvArquivo_(b, p.nome + ' (' + p.codigo + ')', true));
    if (String(b.action || '').indexOf('pdv') === 0) return json_(pdvAcao_(b, p));   // 1.3.0: app dos operadores
    var nv = nivel_(p);
    if (!nv) return json_({ ok: false, erro: 'SEM_ACESSO', msg: 'Você ainda não tem acesso ao app Conferência de Caixas. Peça ao gerente para liberar o seu código.' });
    var quem = p.nome + ' (' + p.codigo + ')', grava = nv !== 'VER' && nv !== 'CANC' && nv !== 'REL', gerencia = nv === 'GERENCIAR';
    if (nv === 'CANC' && b.action !== 'carregar') return json_({ ok: false, erro: 'SO_LEITURA', msg: 'Seu acesso é só para ver o relatório de vendas canceladas.' });
    if (nv === 'REL' && ['carregar', 'salvar', 'banhoComparar'].indexOf(b.action) < 0 && b.action !== 'relTarefa') return json_({ ok: false, erro: 'SO_RELATORIOS', msg: 'Seu acesso é só para os relatórios do B2Click.' });
    var sub = nv === 'SUBSTITUTO' ? subDe_(p) : null; if (sub && b.action === 'salvar') { var ng = subNega_(sub, b.ops); if (ng) return json_({ ok: false, erro: 'SUBSTITUTO', msg: ng }); }
    if (sub && b.action === 'banhoComparar') return json_(sub.menus.indexOf(b.so === 'opnf' ? 'fechamentos' : 'relatorios') >= 0 ? subBanho_(b) : { ok: false, erro: 'SUBSTITUTO', msg: 'Essa tela não foi liberada para você.' });
    var negado = { ok: false, erro: 'SO_LEITURA', msg: 'Seu acesso é só para ver. Peça ao gerente para liberar a edição.' };
    var soGerente = { ok: false, erro: 'SO_GERENTE', msg: 'Só quem gerencia o app pode fazer isso.' };
    switch (b.action) {
      case 'carregar': return json_(carregar_(b.desde, p, nv));
      case 'relCancVis': return json_(gerencia || ehGerente_(p) ? relCancSalvar_(b, quem) : soGerente);
      case 'relTarefa': return json_(relPode_(p, nv) ? relTarefa_(p) : soGerente);
      case 'banhoComparar': return json_(relPode_(p, nv) ? banhoComparar_(b) : soGerente);
      case 'salvar': {
        if (Array.isArray(b.ops) && b.ops.some(function (o) { return o && (o.col === 'rec' || o.col === 'som' || o.col === 'cof'); }) && !gerencia && !ehGerente_(p) && !(subTem_(sub, 'recados') && b.ops.every(function (o) { return o && o.col !== 'som' && o.col !== 'cof'; }))) return json_(soGerente);
        var soRel = !grava && relPode_(p, nv) && Array.isArray(b.ops) && b.ops.every(function (o) { return o && o.col === 'rel' && o.data != null; });   // líder de caixa e gerente anexam relatórios, sem apagar
        return json_(grava || soRel ? salvar_(b.ops, quem, gerencia, relPode_(p, nv)) : negado);
      }
      case 'cofreConferir': return json_(grava || ehGerente_(p) ? cofreConferir_(b, p, quem) : negado);
      case 'conferirPdv': return json_(grava || ehGerente_(p) ? pdvConferir_(b, quem) : soGerente);
      case 'historicoPdv': return json_(grava || ehGerente_(p) ? pdvHistorico_(b) : soGerente);
      case 'verColega': return json_(gerencia || ehGerente_(p) ? (b.codigo ? verColegaMuda_(b) : verColegaLista_()) : soGerente);
      case 'rankPdv': return json_(gerencia || ehGerente_(p) ? pdvRankGer_(b) : soGerente);
      case 'conversaPdv': return json_(grava || ehGerente_(p) ? pdvConversa_(b, p, quem, true) : soGerente);
      case 'concluirPdv': return json_(!pdvFl_(pdvCfg_(), 'concGer') ? { ok: false, erro: 'Concluir pelo caixa está desligado em ⚙.' } : grava || ehGerente_(p) ? pdvConclui_(b, quem) : soGerente);
      case 'excluirPdv': return json_(gerencia || ehGerente_(p) || subTem_(sub, 'excluir') ? pdvExcluir_(b, p, quem) : soGerente);
      case 'apagadosListar': return json_(gerencia || ehGerente_(p) ? apagadosListar_() : soGerente);
      case 'relAcessos': return json_(gerencia || ehGerente_(p) ? relAcessos_(b, quem) : soGerente);
      case 'arquivoEnviar': return json_(grava ? arquivoEnviar_(b, quem) : negado);
      case 'arquivoBaixar': return json_(arquivoBaixar_(b.id));
      case 'arquivoApagar': return json_(grava ? arquivoApagar_(b.id, quem) : negado);
      case 'teams': return json_(grava ? teams_(b, quem) : negado);
      case 'teamsConfig': return json_(gerencia ? teamsConfig_(b, quem) : soGerente);
      case 'substListar': return json_(gerencia ? subTela_() : soGerente);
      case 'substSalvar': return json_(gerencia ? subSalvar_(b, quem) : soGerente);
      case 'substResumo': return json_(gerencia ? subResumo_(b) : soGerente);
      case 'acessosListar': return json_(gerencia ? acessosListar_() : soGerente);
      case 'acessosSalvar': return json_(gerencia ? acessosSalvar_(b.lista, quem) : soGerente);
      case 'agenda': return json_(agenda_(b));
      case 'agendaCfg': return json_(gerencia ? agendaCfg_(b, quem) : soGerente);
      case 'roboCodigo': return json_(gerencia ? roboCodigo_(quem) : soGerente);
    }
    return json_({ ok: false, erro: 'Ação desconhecida: ' + b.action });
  } catch (err) {
    return json_({ ok: false, erro: 'Falha no servidor: ' + (err && err.message || err) });
  }
}

/* ---------- 1.6.0: agenda do Outlook (calendário publicado em ICS, só leitura). O link fica nas Propriedades e não volta para a tela. ---------- */
function agendaCfg_(b, quem) {
  var pr = PropertiesService.getScriptProperties(), u = String(b.link || '').trim().replace(/^webcals?:/i, 'https:');
  if (b.tirar) { pr.deleteProperty('AGENDA_ICS'); agendaLimpa_(); log_(quem, 'agenda', 'desligada'); return { ok: true, ligada: false }; }
  if (!/^https:\/\/outlook\.(office365|office|live)\.com\/[^\s]+\.ics$/i.test(u)) return { ok: false, erro: 'Cole o link ICS do Outlook (começa com https://outlook.office365.com e termina em .ics).' };
  var t = agendaBaixa_(u); if (!t) return { ok: false, erro: 'O Outlook não respondeu com um calendário nesse link. Confira se é o link ICS.' };
  pr.setProperty('AGENDA_ICS', u); agendaLimpa_(); log_(quem, 'agenda', 'ligada'); return { ok: true, ligada: true };
}
function agendaLimpa_() { CacheService.getScriptCache().remove('agenda_ics'); }
function agendaBaixa_(u) { try { var r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true }), t = r.getContentText(); return r.getResponseCode() === 200 && t.indexOf('BEGIN:VCALENDAR') >= 0 ? t : ''; } catch (e) { return ''; } }
/** Compromissos de 7 dias atrás a 45 dias à frente. Guarda 15 min. */
function agenda_(b) {
  var u = PropertiesService.getScriptProperties().getProperty('AGENDA_ICS'); if (!u) return { ok: true, ligada: false, lista: [] };
  var c = CacheService.getScriptCache(), g = !b.forcar && c.get('agenda_ics'); if (g) return JSON.parse(g);
  var t = agendaBaixa_(u); if (!t) return { ok: true, ligada: true, erro: 'O Outlook não respondeu agora.', lista: [] };
  var f = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 86400000), 'America/Recife', 'yyyy-MM-dd'); };
  var o = { ok: true, ligada: true, em: agora_(), lista: icsLer_(t, f(-7), f(45)).slice(0, 600) };
  try { var s = JSON.stringify(o); if (s.length < 90000) c.put('agenda_ics', s, 900); } catch (e) { } return o;
}
/** Lê o ICS: eventos soltos, repetidos (RRULE), dias tirados (EXDATE) e mudados (RECURRENCE-ID). Horário de Brasília/Recife. */
function icsLer_(txt, de, ate) {
  var L = String(txt).replace(/\r?\n[ \t]/g, '').split(/\r?\n/), E = [], e = null, dentro = 0;
  var lim = function (s) { return String(s || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim(); };
  var pd = function (n) { return ('0' + n).slice(-2); }, iso = function (d) { return d.getUTCFullYear() + '-' + pd(d.getUTCMonth() + 1) + '-' + pd(d.getUTCDate()); };
  var dt = function (v) { var m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z?))?/.exec(v); if (!m) return null; var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))); if (m[6]) d = new Date(d.getTime() - 3 * 3600000); return { d: d, dia: !m[4] }; };
  L.forEach(function (l) {
    if (l === 'BEGIN:VEVENT') { e = { ex: {} }; dentro = 0; return; } if (l === 'END:VEVENT') { if (e && e.ini) E.push(e); e = null; return; }
    if (!e) return; if (/^BEGIN:/.test(l)) { dentro++; return; } if (/^END:/.test(l)) { dentro--; return; } if (dentro) return;
    var m = /^([A-Z-]+)((?:;(?:"[^"]*"|[^:"])*)?):(.*)$/.exec(l); if (!m) return; var v = m[3];
    if (m[1] === 'DTSTART') e.ini = dt(v); else if (m[1] === 'DTEND') e.fim = dt(v); else if (m[1] === 'SUMMARY') e.t = lim(v); else if (m[1] === 'LOCATION') e.l = lim(v); else if (m[1] === 'UID') e.uid = v;
    else if (m[1] === 'RRULE') e.r = v; else if (m[1] === 'STATUS') e.st = v; else if (m[1] === 'RECURRENCE-ID') e.rid = dt(v); else if (m[1] === 'EXDATE') v.split(',').forEach(function (x) { var d = dt(x); if (d) e.ex[iso(d.d)] = 1; });
  });
  var mud = {}; E.forEach(function (x) { if (x.rid) mud[x.uid + '|' + iso(x.rid.d)] = 1; });
  var out = [], poe = function (x, d, rep) { var s = iso(d); if (s < de || s > ate || x.st === 'CANCELLED' || /^(cancel(ed|ado|ada)):/i.test(x.t || '')) return;
    var dur = x.fim ? x.fim.d.getTime() - x.ini.d.getTime() : 0, f = new Date(d.getTime() + dur);
    out.push({ d: s, h: x.ini.dia ? '' : pd(d.getUTCHours()) + ':' + pd(d.getUTCMinutes()), f: x.ini.dia || !dur ? '' : pd(f.getUTCHours()) + ':' + pd(f.getUTCMinutes()), t: (x.t || 'Compromisso').slice(0, 140), l: (x.l || '').slice(0, 80), r: rep }); };
  var SEM = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  E.forEach(function (x) {
    if (!x.r) return poe(x, x.ini.d, ''); var R = {}; x.r.split(';').forEach(function (p) { var i = p.indexOf('='); R[p.slice(0, i)] = p.slice(i + 1); });
    var iv = Math.max(1, +R.INTERVAL || 1), n = 0, max = +R.COUNT || 1e9, u = R.UNTIL ? dt(R.UNTIL) : null, uf = u ? (u.dia ? iso(u.d) : iso(u.d)) : '9999', i0 = x.ini.d, by = R.BYDAY ? R.BYDAY.split(',') : [], md = R.BYMONTHDAY ? R.BYMONTHDAY.split(',').map(Number) : [], bm = R.BYMONTH ? R.BYMONTH.split(',').map(Number) : [], sp = R.BYSETPOS ? R.BYSETPOS.split(',').map(Number) : [];
    var rep = R.FREQ === 'DAILY' || (R.FREQ === 'WEEKLY' && iv === 1 && by.length >= 5) ? 'dia' : R.FREQ === 'WEEKLY' ? 'semana' : R.FREQ === 'MONTHLY' ? 'mes' : 'ano', fim = 0;
    var val = function (d) { var s = iso(d); if (d < i0) return; if (s > uf || n >= max || s > ate) { fim = 1; return; } n++; if (!x.ex[s] && !mud[x.uid + '|' + s]) poe(x, d, rep); };
    var no = function (a, m, dia) { return new Date(Date.UTC(a, m, dia, i0.getUTCHours(), i0.getUTCMinutes())); };
    var doMes = function (a, m) { var nd = new Date(Date.UTC(a, m + 1, 0)).getUTCDate(), D = [];
      for (var k = 1; k <= nd; k++) { var w = SEM[new Date(Date.UTC(a, m, k)).getUTCDay()], ok = !by.length && !md.length ? k === i0.getUTCDate() : true;
        if (md.length) ok = ok && (md.indexOf(k) >= 0 || md.indexOf(k - nd - 1) >= 0);
        if (by.length) ok = ok && by.some(function (q) { var z = /^([+-]?\d+)?([A-Z]{2})$/.exec(q); return z && z[2] === w && (!z[1] || (+z[1] > 0 ? Math.ceil(k / 7) === +z[1] : Math.ceil((nd - k + 1) / 7) === -z[1])); });
        if (ok) D.push(k); }
      if (sp.length) D = sp.map(function (q) { return D[q > 0 ? q - 1 : D.length + q]; }).filter(Boolean); return D; };
    for (var k = 0; k < 4000 && !fim; k++) {
      if (R.FREQ === 'DAILY') { var dd = new Date(i0.getTime() + k * iv * 86400000); if (by.length && by.indexOf(SEM[dd.getUTCDay()]) < 0) { if (iso(dd) > ate) fim = 1; continue; } val(dd); }
      else if (R.FREQ === 'WEEKLY') { var ws = R.WKST ? SEM.indexOf(R.WKST) : 1, b0 = new Date(i0.getTime() - ((i0.getUTCDay() - ws + 7) % 7) * 86400000 + k * iv * 7 * 86400000), ds = by.length ? by : [SEM[i0.getUTCDay()]]; for (var j = 0; j < 7 && !fim; j++) { var dj = new Date(b0.getTime() + j * 86400000); if (ds.indexOf(SEM[dj.getUTCDay()]) >= 0) val(dj); } if (iso(b0) > ate) fim = 1; }
      else if (R.FREQ === 'MONTHLY') { var mm = i0.getUTCMonth() + k * iv, a1 = i0.getUTCFullYear() + Math.floor(mm / 12); doMes(a1, mm % 12).forEach(function (q) { if (!fim) val(no(a1, mm % 12, q)); }); if (iso(no(a1, mm % 12, 1)) > ate) fim = 1; }
      else if (R.FREQ === 'YEARLY') { var a2 = i0.getUTCFullYear() + k * iv; (bm.length ? bm : [i0.getUTCMonth() + 1]).forEach(function (q) { doMes(a2, q - 1).forEach(function (z) { if (!fim) val(no(a2, q - 1, z)); }); }); if (a2 + '-01-01' > ate) fim = 1; }
      else { val(i0); fim = 1; }
    }
  });
  return out.sort(function (a, b) { return (a.d + a.h + a.t) < (b.d + b.h + b.t) ? -1 : 1; });
}

/* ---------- registros ---------- */
function lerAba_(col) {
  if (LM_[col]) return LM_[col];
  var sh = aba_(COLS[col], CAB), n = sh.getLastRow();
  return LM_[col] = n < 2 ? [] : sh.getRange(2, 1, n - 1, CAB.length).getValues();
}
function carregar_(desde, p, nv) {
  var sbx = nv === 'SUBSTITUTO' ? subDe_(p) : null, docs = {}, max = desde || '', rel = relPode_(p, nv), cv = rel ? 'todos' : relCancVer_(p);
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
      if (c === 'pdv' && !desde && (d.status === 'CONFERIDO' || d.status === 'EXCLUIDO') && String(d.data) < corte) return;
      if (c === 'pdv' && d.status === 'EXCLUIDO' && nv !== 'GERENCIAR' && !ehGerente_(p)) d = { status: 'EXCLUIDO', data: d.data, cod: d.cod, val: {}, operador: {} };   // só o gerente e o administrador consultam o que foi excluído
      if (c === 'cof' && !desde && d.status !== 'PENDENTE' && String(d.data) < corte) return;
      if (c === 'som') return;   // somas em andamento são só do próprio operador
      if (c === 'rec' && nv !== 'GERENCIAR' && !ehGerente_(p) && !subTem_(sbx, 'recados')) return;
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
  var pr = PropertiesService.getScriptProperties(), sb = sbx;
  return { ok: true, versao: VERSAO, ate: max || agora_(), completo: !desde, docs: docs, apagados: apagados,
    pessoa: { codigo: p.codigo, nome: p.nome, nivel: nv, gerente: nv === 'GERENCIAR', admin: !!p.admin, edita: nv !== 'VER' && nv !== 'CANC' && nv !== 'REL', rel: rel, liderCaixa: ehLiderCaixa_(p), relCanc: cv || '', grupo: grupoDe_(p), ehGerente: ehGerente_(p), externo: !!p.externo, menus: sb ? sb.menus : null, mais: sb ? sb.mais || [] : null, subst: sb ? { de: sb.de, ate: sb.ate } : null },
    relCodigos: (nv === 'GERENCIAR' || ehGerente_(p)) ? relCodigos_() : [],
    relCancVis: (nv === 'GERENCIAR' || ehGerente_(p)) ? relCancCfg_() : null,
    colabs: rel ? colabsRel_(p) : [], operadores: (nv === 'GERENCIAR' || ehGerente_(p) || subTem_(sbx, 'recados')) ? pdvOperadores_(pdvCfg_()) : [],
    teams: { grupo: !!pr.getProperty('TEAMS_GRUPO'), eu: !!pr.getProperty('TEAMS_EU') },
    robo: { visto: pr.getProperty('ROBO_VISTO') || '', versao: pr.getProperty('ROBO_VERSAO') || '', chave: !!pr.getProperty('ROBO_CHAVE_H') } };
}
/** ops: [{col, id, data}] (data null = apagar). Grava tudo de uma vez, com trava. */
function salvar_(ops, quem, gerencia, rel) {
  if (!ops || !ops.length) return { ok: true, n: 0 };
  if (ops.length > 500) return { ok: false, erro: 'Muitos registros de uma vez (máx. 500).' };
  var lock = LockService.getScriptLock(); lock.waitLock(25000); reler_();
  try {
    var porCol = {}, em = carimbo_(), res = [];
    ops.forEach(function (o) {
      if (!COLS[o.col]) throw new Error('Coleção inválida: ' + o.col);
      if (o.col === 'pdv' && o.data == null) throw new Error('Use Excluir no fechamento: ele fica guardado no histórico.');
      if (o.col === 'cof' && o.data == null) throw new Error('Lançamento do cofre não se apaga: cancele.');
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
  } finally { reler_(); lock.releaseLock(); }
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
  if (p.apps && typeof p.apps.pdv === 'string') return p.apps.pdv === 'sim';   // 1.9.0: central de usuários
  var cod = String(p.codigo).toLowerCase();
  if ((c.codigos || []).some(function (x) { return String(x).toLowerCase() === cod; })) return true;
  if (lerAcessos_().some(function (x) { return x.codigo.toLowerCase() === cod; })) return true;
  if (p.posto && p.posto !== '*' && String(p.posto) !== String(c.posto || '16')) return false;
  return (Array.isArray(c.grupos) ? c.grupos : ['caixa', 'lider']).indexOf(grupoDe_(p)) >= 0;
}
function pdvMeus_(p) {
  var l = []; lerAba_('pdv').forEach(function (r) { try { var d = JSON.parse(r[2]); if (d.operador && String(d.operador.codigo) === String(p.codigo)) { d.id = String(r[0]); l.push(d); } } catch (e) { } });
  return l.sort(function (a, b) { return String(b.enviado_em || b.recebido_em).localeCompare(String(a.enviado_em || a.recebido_em)); });
}
/* 1.4.0: o que o operador vê. Enquanto confere e até 10 min depois do envio: tudo. Depois: só sobra/falta, se foi validado e a mensagem do gerente.
 * Ajuste esquecido: até 08:00 do dia seguinte ao envio. */
var PDV_VER_MIN = 10, PDV_AJ_HORA = '08:00';   // padrão; o gerente muda em ⚙ (cfg/pdv: ver_min, aj_hora)
/** Recurso ligado? Todos nascem ligados; o gerente desliga em ⚙ (cfg/pdv.fl). */
function pdvFl_(c, k) { return !(c && c.fl && c.fl[k] === false); }
function pdvRegras_(c) { var m = Number(c.ver_min); PDV_VER_MIN = c.ver_min != null && isFinite(m) ? Math.max(0, Math.min(1440, m)) : 10; PDV_AJ_HORA = /^\d{2}:\d{2}$/.test(String(c.aj_hora || '')) ? c.aj_hora : '08:00'; }
/** Confere a senha do próprio login (sem abrir outra sessão). Conta os erros como o login. */
function pdvSenha_(p, senha) {
  if (!senha) return 'Digite a sua senha.';
  return luTrava_(function () {
    var r = luLinhaSenha_(p.codigo, false), ag = luAgora_(); if (!r) return 'Senha não cadastrada. Fale com o gerente.';
    if (r.BloqueadoAte && r.BloqueadoAte > ag) return 'Muitas tentativas erradas. Tente de novo às ' + r.BloqueadoAte.slice(11, 16) + '.';
    if (luCandidatos_(r).some(function (h) { return luConfere_(h, senha); })) { if (r.Erros && r.Erros !== '0') { r.Erros = '0'; luGravar_('LoginSenhas', r); } return ''; }
    r.Erros = String((+r.Erros || 0) + 1); if (+r.Erros >= LU_MAX_ERROS) { r.BloqueadoAte = Utilities.formatDate(new Date(Date.now() + LU_BLOQUEIO_MIN * 60000), 'America/Recife', 'yyyy-MM-dd HH:mm:ss'); r.Erros = '0'; }
    luGravar_('LoginSenhas', r); return r.BloqueadoAte > ag ? 'Muitas tentativas erradas. Bloqueado por ' + LU_BLOQUEIO_MIN + ' minutos.' : 'Senha incorreta.';
  });
}
/* recados do gerente para o operador (aba Recados): texto, foto, vídeo, áudio, PDF e o resultado de vendas da própria pessoa */
function pdvRecs_(p) {
  var h = agora_().slice(0, 10), eu = String(p.codigo).toLowerCase();
  return pdvLer_('rec').filter(function (r) { return r.id && !(r.de && r.de > h) && !(r.ate && r.ate < h) && (r.para || []).some(function (x) { return x === '*' || String(x).toLowerCase() === eu; }); })
    .sort(function (a, b) { return String(b.criado_em).localeCompare(String(a.criado_em)); }).slice(0, 10)
    .map(function (r) { return { id: r.id, texto: r.texto || '', arquivos: r.arquivos || [], vendas: !!r.vendas, criado_em: r.criado_em, por: r.por_nome || 'Gerente', visto: !!((r.vistos || {})[eu]) }; });
}
/* somas que o operador adianta durante o turno: um registro por pessoa; o que passou de 3 dias sai sozinho */
function pdvSomas_(p) {
  var id = 'som-' + String(p.codigo).toLowerCase(), d = pdvLer_('som').filter(function (x) { return x.id === id; })[0] || { formas: [] }, lim = Utilities.formatDate(new Date(Date.now() - 3 * 86400000), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss");
  d.formas = (d.formas || []).map(function (f) { return { cod: f.cod || null, nome: f.nome, lotes: (f.lotes || []).filter(function (l) { return l.em > lim; }), antes: (f.antes || []).filter(function (l) { return l.em > lim; }) }; }).filter(function (f) { return f.lotes.length || f.antes.length; });
  d.desp = (d.desp || []).filter(function (x) { return x.em > lim; });   // 1.8.0: despesas lançadas durante o turno
  delete d.id; d.codigo = String(p.codigo); return d;
}
function pdvSoma_(b, p, quem) {
  var num = function (l) { return (Array.isArray(l) ? l : []).slice(0, 600).filter(function (x) { return typeof x === 'number' && isFinite(x) && Math.abs(x) < 1e6; }).map(function (x) { return Math.round(x * 100) / 100; }); };
  var nome = String(b.nome || '').trim().slice(0, 60), cod = parseInt(b.cod, 10) || null, it = num(b.itens), id = String(b.id || '').slice(0, 40); if (!nome || !id) return { ok: false, erro: 'Escolha a forma de pagamento.' };
  var d = pdvSomas_(p), f = d.formas.filter(function (x) { return (cod && x.cod === cod) || x.nome === nome; })[0]; if (!f) { f = { cod: cod, nome: nome, lotes: [], antes: [] }; d.formas.push(f); }
  if (f.lotes.some(function (l) { return l.id === id; })) return { ok: true, somas: d.formas };   // repetiu o envio
  if (b.modo === 'troca') { var an = (Array.isArray(b.antes) ? b.antes : []).slice(-10).map(function (g) { return { em: String(g.em || '').slice(0, 19), itens: num(g.itens) }; }).filter(function (g) { return g.itens.length; }), mesmo = an.length === f.antes.length, em = mesmo && f.lotes.length ? f.lotes[f.lotes.length - 1].em : agora_(); f.antes = an; f.lotes = it.length ? [{ id: id, em: em, itens: it }] : []; }
  else if (it.length) f.lotes.push({ id: id, em: agora_(), itens: it });
  d.formas = d.formas.filter(function (x) { return x.lotes.length || x.antes.length; }); if (JSON.stringify(d).length > 45000) return { ok: false, erro: 'Muitas somas guardadas. Reinicie alguma forma.' };
  var g = salvar_([{ col: 'som', id: 'som-' + String(p.codigo).toLowerCase(), data: d }], quem, false, false); return g.ok ? { ok: true, somas: d.formas } : g;
}
/** Fechamento enviado: tira da lista as somas que entraram nele. */
function pdvSomasUsadas_(ids, p) { if (!Array.isArray(ids) || !ids.length) return null; var d = pdvSomas_(p); d.desp = d.desp.filter(function (x) { return ids.indexOf(x.id) < 0; }); d.formas.forEach(function (f) { var n = f.lotes.length; f.lotes = f.lotes.filter(function (l) { return ids.indexOf(l.id) < 0; }); if (f.lotes.length < n) f.antes = []; }); d.formas = d.formas.filter(function (f) { return f.lotes.length || f.antes.length; }); return { col: 'som', id: 'som-' + String(p.codigo).toLowerCase(), data: d }; }
/** 1.8.0: despesa lançada durante o turno (pela calculadora). Fica guardada e entra sozinha no fechamento da própria pessoa. */
function pdvDespesa_(b, p, quem) {
  var d = pdvSomas_(p), x = b.item || {}, id = String(b.op === 'cancelar' ? b.id : x.id || '').slice(0, 40), g, chave = 'som-' + String(p.codigo).toLowerCase();
  if (b.op === 'cancelar') { var n = d.desp.length; d.desp = d.desp.filter(function (y) { return y.id !== id; }); if (d.desp.length === n) return { ok: true, desp: d.desp }; }
  else {
    if (!/^[a-z0-9-]{6,40}$/.test(id)) return { ok: false, erro: 'Lançamento sem identificação. Atualize a página.' };
    if (d.desp.some(function (y) { return y.id === id; })) return { ok: true, desp: d.desp };   // repetiu o envio
    var v = Math.round((Number(x.valor) || 0) * 100) / 100; if ((!(v > 0) && !(v === 0 && Array.isArray(x.fotos) && x.fotos.some(function (f) { return f && f.asset; }))) || v > 99999.99) return { ok: false, erro: 'Confira o valor da despesa.' };
    d.desp.push({ id: id, em: agora_().slice(0, 19), valor: v || null, descricao: String(x.descricao || '').slice(0, 120), fotos: (Array.isArray(x.fotos) ? x.fotos : []).slice(0, 6).filter(function (f) { return f && f.asset; }).map(function (f) { return { asset: String(f.asset), mime: String(f.mime || ''), nome: String(f.nome || '').slice(0, 80) }; }) });
    if (JSON.stringify(d).length > 45000) return { ok: false, erro: 'Muitos lançamentos guardados. Fale com o gerente.' };
  }
  g = salvar_([{ col: 'som', id: chave, data: d }], quem, false, false); if (!g.ok) return g; log_(quem, 'pdvDespesa', (b.op === 'cancelar' ? 'cancelou ' : 'lançou ') + id); return { ok: true, desp: d.desp };
}
/** 1.8.0: guarda o que já foi conferido no fechamento que chegou por arquivo, para continuar em outro aparelho. Não envia nem mexe nos valores do caixa. */
function pdvGuarda_(b, p, quem) {
  var lk = LockService.getScriptLock(); lk.waitLock(20000); reler_();   // o gerente pode estar concluindo este mesmo fechamento
  try {
    var R = b.rasc && typeof b.rasc === 'object' ? b.rasc : null, d = b.id ? pdvMeus_(p).filter(function (x) { return x.id === String(b.id); })[0] : null; if (b.id && !d) return { ok: false, erro: 'Não achei esse fechamento.' };
    if (!b.id) {   // começou pela foto ou digitando: cria o registro em preenchimento
      if (!R) return { ok: false, erro: 'Nada para guardar.' }; var ruim = pdvConfere_(R, false); if (ruim) return { ok: false, erro: ruim };
      d = pdvLer_('pdv').filter(function (x) { return x.id && x.status !== 'EXCLUIDO' && x.data === R.data && Number(x.cod) === Number(R.cod); })[0]; if (d && String(d.operador.codigo) !== String(p.codigo)) return { ok: false, erro: 'O turno ' + R.cod + ' já está com outro operador.' };
      if (!d) d = { id: R.data + '-' + Number(R.cod) + '-' + Utilities.getUuid().slice(0, 6), data: R.data, cod: Number(R.cod), caixa: R.caixa || null, turno: R.turno || null, abertura: String(R.abertura || '').slice(0, 8), fechamento: String(R.fechamento || '').slice(0, 8), nomeFita: String(R.nomeFita || '').slice(0, 80), val: R.val || {}, lido: R.lido || {}, duvida: [], sangrias: [], opnf: [], formas: [], despesas: [], cheques: [], ajustes: [], fotos: [], obs: '', arquivos: [], operador: { codigo: String(p.codigo), nome: p.nome }, status: 'RECEBIDO', recebido_em: agora_(), recebido_por: quem, recebido_de: 'rascunho' };
    }
    if (d.status !== 'RECEBIDO') return { ok: false, erro: 'Esse fechamento já foi enviado.' };
    var id = d.id; delete d.id; d.rasc = R; d.rasc_em = agora_();
    var g = salvar_([{ col: 'pdv', id: id, data: d }], quem, false, false); if (!g.ok) return g; if (!b.auto) log_(quem, 'pdvGuarda', id); return { ok: true, id: id };
  } finally { lk.releaseLock(); }
}
/** 1.14.0: o gerente conclui o envio pelo caixa, com o que ele já preencheu e anexou. Fica gravado quem concluiu. */
function pdvConclui_(b, quem) {
  var lk = LockService.getScriptLock(); lk.waitLock(20000); reler_();
  try {
    var d = pdvLer_('pdv').filter(function (x) { return x.id === String(b.id); })[0]; if (!d) return { ok: false, erro: 'Fechamento não encontrado.' };
    if (d.status !== 'RECEBIDO') return { ok: false, erro: 'Esse fechamento já foi enviado. Atualize a tela.' };
    var id = d.id, R = d.rasc || {}, em = agora_(), ant = JSON.parse(JSON.stringify(d));
    ['cod', 'data', 'caixa', 'turno', 'abertura', 'fechamento', 'nomeFita', 'val', 'lido', 'duvida', 'sangrias', 'opnf', 'formas', 'fotos', 'despesas', 'cheques', 'ajustes', 'mudou', 'obs', 'supOk', 'faltaMesmo', 'pre_ids'].forEach(function (k) { if (R[k] !== undefined && R[k] !== null) d[k] = R[k]; });
    d.fotos = (d.fotos || []).concat((R.assinada || []).map(function (f) { var y = JSON.parse(JSON.stringify(f)); y.ass = 1; return y; })).filter(function (f) { return f && f.asset; });
    /* 1.15.0: quem conclui confere no lugar do caixa: marca sangrias, suprimento, formas e fichas */
    var MC = b.marcas || {}, ok = function (k) { return MC[k] === 'ok'; }, n2 = function (v) { return (Number(v) || 0).toFixed(2); }, G = {}, junta = function (g, k) { if (MC[k]) G[g] = G[g] === 'ruim' || MC[k] === 'ruim' ? 'ruim' : 'ok'; };
    if (b.marcas) { (d.sangrias || []).forEach(function (s, i) { var k = 's|' + i + '|' + n2(s.valor); if (ok(k)) s.visto = true; junta('cofre', k); }); if (ok('sup')) d.supOk = true; junta('cofre', 'sup');
      (d.formas || []).forEach(function (f, i) { var k = 'f|' + i + '|' + n2(f.total); if (ok(k) && !(f.itens || []).length) { f.papel = true; f.st = 'ok'; f.dif = 0; } junta('formas', k); });
      (d.opnf || []).forEach(function (o, i) { var k = 'o|' + i, al = o.alvo != null ? o.alvo : o.qtd; if (ok(k) && al != null) o.contei = al; junta('formas', k); });
      ['fita', 'mov', 'desp', 'cheq', 'aj'].forEach(function (k) { junta(k, k); }); d.conf = { itens: G, obs: '', hist: [{ em: em, por: quem, st: 'CONCLUIU', mot: '' }] }; }
    var ruim = pdvConfere_(d, true); if (ruim) return { ok: false, erro: ruim + ' O caixa precisa preencher essa parte.' };
    if (pdvLer_('pdv').some(function (x) { return x.id && x.id !== id && x.status !== 'EXCLUIDO' && x.data === d.data && Number(x.cod) === Number(d.cod); })) return { ok: false, erro: 'Já existe outro fechamento do turno ' + d.cod + ' nesse dia.' };
    delete d.id; delete d.rasc; delete d.rasc_em; d.status = 'ENVIADO'; d.enviado_em = em; d.janela = em; d.vezes = 1; d.assinado = 'gerente'; d.concluido_por = quem; d.concluido_em = em;
    var op = { codigo: d.operador.codigo, nome: d.operador.nome }, ops = pdvMov_(d, id, op.nome, ant); ops.push({ col: 'pdv', id: id, data: d }); var us = pdvSomasUsadas_((d.pre_ids || []).concat((d.despesas || []).map(function (x) { return x.id; })), op); if (us) ops.push(us);
    var g = salvar_(ops, quem, true, false); if (!g.ok) return g; log_(quem, 'pdvConclui', id + ' por ' + op.nome); return { ok: true, id: id };
  } finally { lk.releaseLock(); }
}
/** O envio do caixa chegou depois que o gerente concluiu: valem os dados do gerente; só entram os anexos que faltavam. */
function pdvJunta_(ant, d, quem) {
  var id = ant.id; delete ant.id; if (!(ant.fotos || []).some(function (f) { return f.ass; })) ant.fotos = (ant.fotos || []).concat((d.fotos || []).filter(function (f) { return f && f.ass && f.asset; }));
  ['despesas', 'cheques', 'ajustes'].forEach(function (k) { (d[k] || []).forEach(function (x) { if (!(ant[k] || []).some(function (y) { return y.id === x.id; })) (ant[k] = ant[k] || []).push(x); }); });
  ant.op_envio = { em: agora_(), sf: (d.val || {}).sf, assinado_em: String(d.assinado_em || '').slice(0, 19) };
  var g = salvar_([{ col: 'pdv', id: id, data: ant }], quem, false, false); if (!g.ok) return g; log_(quem, 'pdvEnviar', id + ' juntado ao que o gerente concluiu'); return { ok: true, id: id, concluido: true };
}
/** 1.12.2: lançamento retroativo = o turno terminou em outro dia, mais de 6 h antes de a fita chegar. A mesma conta de COFRE.retro (pdv/cofre.js). */
function pdvRetro_(d) {
  var hr = function (h) { h = String(h || ''); return /^\d{2}:\d{2}/.test(h) ? (h.length === 5 ? h + ':00' : h.slice(0, 8)) : ''; }, ms = function (h) { return new Date(d.data + 'T' + h + '-03:00').getTime(); };
  var ini = ms(hr(d.abertura) || '00:00:00'), fim = ms(hr(d.fechamento) || '23:59:59'), ref = new Date(String(d.recebido_em).slice(0, 19) + '-03:00').getTime(); if (fim < ini) fim += 86400000;
  var dia = function (t) { return new Date(t - 3 * 3600000).toISOString().slice(0, 10); }; return ref - fim > 6 * 3600000 && dia(fim) < dia(ref);
}
/** 1.8.0: quem tem fechamento anexado e ainda não terminou. Só nome e código, nenhum valor. */
function pdvCaixas_() {
  var v = {}, lim = Utilities.formatDate(new Date(Date.now() - 2 * 86400000), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss");
  pdvLer_('pdv').forEach(function (x) { if (x.status !== 'RECEBIDO' || !(String(x.recebido_em) > lim) || !x.operador) return;
    var o = v[x.operador.codigo] = v[x.operador.codigo] || { codigo: String(x.operador.codigo), nome: String(x.operador.nome).split(' ').slice(0, 2).join(' '), fecha: false, retro: [] };
    if (!pdvRetro_(x)) o.fecha = true; else if (o.retro.indexOf(x.data) < 0) o.retro.push(x.data); });
  return { ok: true, caixas: Object.keys(v).map(function (k) { return v[k]; }) };
}
/** 1.8.0: computador onde a pessoa costuma trabalhar (agente impressor), para aparecer primeiro na lista de impressoras do celular. */
function pdvPc_(p, pc) { var pr = PropertiesService.getScriptProperties(), k = 'PC_' + String(p.codigo).toLowerCase(), v = String(pc || '').replace(/[^\w .-]/g, '').slice(0, 40); if (v && pr.getProperty(k) !== v) pr.setProperty(k, v); return v || pr.getProperty(k) || ''; }
/* ---------- 1.7.0: cofre. O operador lança a sangria que levou ao cofre (SG) e o suprimento que recebeu dele (SP); o gerente confere o dinheiro.
 * Não cria lançamento no fluxo: o app do gerente soma o que a fita ainda não trouxe (cofre.js). Nada é apagado: cancelar deixa marcado. */
function pdvCofreMeus_(p) {
  var lim = Utilities.formatDate(new Date(Date.now() - 2 * 86400000), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss"), eu = String(p.codigo);
  return pdvLer_('cof').filter(function (x) { return x.id && x.status !== 'CANCELADO' && String((x.operador || {}).codigo) === eu && x.em > lim; }).sort(function (a, b) { return a.em < b.em ? -1 : 1; })
    .map(function (x) { return { id: x.id, data: x.data, em: x.em, tipo: x.tipo, valor: x.valor, obs: x.obs || '', status: x.status, valor_conferido: x.valor_conferido == null ? null : x.valor_conferido }; });
}
function pdvCofre_(b, p, quem) {
  var id = String(b.id || ''), t = pdvLer_('cof'), ja = t.filter(function (x) { return x.id === id; })[0], g;
  if (b.op === 'cancelar') {
    if (!ja || String((ja.operador || {}).codigo) !== String(p.codigo)) return { ok: false, erro: 'Não achei esse lançamento.' };
    if (ja.status === 'CANCELADO') return { ok: true, cofre: pdvCofreMeus_(p) }; if (ja.status !== 'PENDENTE') return { ok: false, erro: 'O gerente já conferiu esse valor. Fale com ele para corrigir.' };
    delete ja.id; ja.status = 'CANCELADO'; ja.cancelado_em = agora_(); g = salvar_([{ col: 'cof', id: id, data: ja }], quem, false, false); if (!g.ok) return g;
    log_(quem, 'cofreCancelar', id + ' ' + ja.tipo + ' ' + ja.valor); return { ok: true, cofre: pdvCofreMeus_(p) };
  }
  if (!/^[a-z0-9-]{8,60}$/.test(id)) return { ok: false, erro: 'Lançamento sem identificação. Atualize a página.' };
  if (ja) return String((ja.operador || {}).codigo) === String(p.codigo) ? { ok: true, cofre: pdvCofreMeus_(p) } : { ok: false, erro: 'Tente de novo.' };   // repetiu o envio: não lança duas vezes
  var v = Math.round((Number(b.valor) || 0) * 100) / 100; if (b.tipo !== 'SG' && b.tipo !== 'SP') return { ok: false, erro: 'Escolha sangria ou suprimento.' }; if (!(v > 0) || v > 99999.99) return { ok: false, erro: 'Confira o valor.' };
  var em = agora_(); g = salvar_([{ col: 'cof', id: id, data: { data: em.slice(0, 10), em: em.slice(0, 19), tipo: b.tipo, valor: v, obs: String(b.obs || '').slice(0, 200), operador: { codigo: String(p.codigo), nome: p.nome }, status: 'PENDENTE' } }], quem, false, false); if (!g.ok) return g;
  log_(quem, 'cofreLancar', b.tipo + ' ' + v); return { ok: true, cofre: pdvCofreMeus_(p) };
}
/** Gerente: confere (com o valor certo, se for diferente), cancela ou volta para "a conferir". */
function cofreConferir_(b, p, quem) {
  var ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 100), em = agora_(), ops = [], v = b.valor == null ? null : Math.round((Number(b.valor) || 0) * 100) / 100;
  if (v != null && (ids.length !== 1 || !(v >= 0) || v > 99999.99)) return { ok: false, erro: 'Confira o valor contado.' };
  pdvLer_('cof').forEach(function (x) { if (ids.indexOf(x.id) < 0) return; var id = x.id; delete x.id;
    if (b.op === 'voltar') { x.status = 'PENDENTE'; delete x.valor_conferido; delete x.conferido_em; delete x.conferido_por; delete x.conferido_obs; delete x.cancelado_em; delete x.cancelado_por; }
    else if (b.op === 'cancelar') { x.status = 'CANCELADO'; x.cancelado_em = em; x.cancelado_por = quem; x.cancelado_motivo = String(b.obs || '').slice(0, 200); }
    else { if (x.status !== 'PENDENTE') return; x.status = 'CONFERIDO'; x.conferido_em = em; x.conferido_por = quem; if (v != null && v !== x.valor) x.valor_conferido = v; if (b.obs) x.conferido_obs = String(b.obs).slice(0, 200); }
    ops.push({ col: 'cof', id: id, data: x }); });
  if (!ops.length) return { ok: true, n: 0 }; var g = salvar_(ops, quem, false, false); if (!g.ok) return g; log_(quem, 'cofreConferir', (b.op || 'conferir') + ' ' + ops.length + (v != null ? ' valor ' + v : '')); return { ok: true, n: ops.length };
}
function pdvVisto_(b, p, quem) {
  var eu = String(p.codigo).toLowerCase(), r = pdvLer_('rec').filter(function (x) { return x.id === String(b.id); })[0]; if (!r || !(r.para || []).some(function (x) { return x === '*' || String(x).toLowerCase() === eu; })) return { ok: false, erro: 'Recado não encontrado.' };
  r.vistos = r.vistos || {}; if (r.vistos[eu]) return { ok: true }; r.vistos[eu] = agora_().slice(0, 16); var id = r.id; delete r.id; return salvar_([{ col: 'rec', id: id, data: r }], quem, false, false);
}
/* meta e venda da própria pessoa, com a mesma conta do Parciais (só leitura na planilha dele). Guarda 90 s para responder rápido. */
function pdvVendas_(aba, posto, de, ate) {
  var sh = luSS_().getSheetByName(aba), o = {}, n = sh ? sh.getLastRow() : 0; if (n < 2) return o; var tz = luSS_().getSpreadsheetTimeZone() || 'America/Recife';
  var cd = sh.getRange(2, 2, n - 1, 2).getValues(), dt = function (x) { return x instanceof Date ? Utilities.formatDate(x, tz, 'yyyy-MM-dd') : String(x); }, L = [];
  cd.forEach(function (r, i) { var d = dt(r[1]); if (String(r[0]) === posto && d >= de && d <= ate) L.push([i + 2, d]); });
  for (var i = 0; i < L.length;) { var j = i; while (j + 1 < L.length && L[j + 1][0] - L[j][0] <= 3) j++; var v = sh.getRange(L[i][0], 4, L[j][0] - L[i][0] + 1, 5).getValues();
    for (var q = i; q <= j; q++) { var r = v[L[q][0] - L[i][0]], x; try { x = JSON.parse(r[3]); } catch (e) { continue; } if (!x.p) continue; var sb = r[4] instanceof Date || (r[4] && r[4].getTime) ? Utilities.formatDate(r[4], tz, 'yyyy-MM-dd HH:mm') : String(r[4] || ''); if (sb.slice(0, 10) === L[q][1] && String(x.p.h || '').slice(0, 5) > sb.slice(11, 16)) x.p.h = sb.slice(11, 16);   /* 1.15.0: relatório do mês lançado no meio do dia dizia 23:59 */ var k = posto + '_' + L[q][1], doc = o[k] = o[k] || { posto: posto, data: L[q][1], parciais: {}, nomes: {} }; doc.parciais[String(x.p.h || r[0]).replace(':', '')] = x.p; Object.assign(doc.nomes, x.nomes || {}); }
    i = j + 1; }
  return o;
}
/** Metas do dia que o líder definiu no Parciais para quem já bateu o mês (só leitura). Se falhar, vale a automática. */
function pdvMarcas_(id) { try { var sh = luSS_().getSheetByName('Marcas'), n = sh ? sh.getLastRow() : 0; if (n < 2) return {}; var c = sh.getRange(2, 1, n - 1, 1).createTextFinder(id).matchEntireCell(true).findNext(); return c ? JSON.parse(sh.getRange(c.getRow(), 4).getValue() || '{}') : {}; } catch (e) { return {}; } }
function pdvMeta_(p, c) {
  var posto = String(p.posto && p.posto !== '*' ? p.posto : c.posto || '16'), t = agora_(), h = t.slice(0, 10), cc = CacheService.getScriptCache(), ck = 'pdvmeta_' + posto + '_' + h, T = null, em = cc.get(ck);
  if (em) try { T = JSON.parse(em); } catch (e) { }
  if (!T) { var lin = luLinhasParciais_('Config').rows.filter(function (r) { return String(r[0]) === posto; })[0]; if (!lin) return { ok: false, erro: 'Posto não encontrado no Parciais.' };
    var cfg = JSON.parse(lin[1]); cfg.codigo = posto; var m0 = h.slice(0, 8) + '01', ini = Utilities.formatDate(new Date(new Date(m0 + 'T12:00:00Z').getTime() - 86400000), 'UTC', 'yyyy-MM-dd');
    var vv = pdvVendas_('Vendedores', posto, ini, h), vp = pdvVendas_('Parciais', posto, m0, h);
    T = METAS_.tudo(cfg, vv, vp, h, (+t.slice(11, 13)) * 60 + (+t.slice(14, 16)), pdvMarcas_(posto + '_' + m0)); T.em = t.slice(0, 16); T.ult = pdvUlt_(vv) || pdvUlt_(vp);
    try { var s = JSON.stringify(T); if (s.length < 95000) cc.put(ck, s, 90); } catch (e) { } }
  var eu = T.p[String(p.codigo)] || null, r = { ok: true, em: T.em, ult: T.ult || null, cod: String(p.codigo), nome: p.nome, fl: { fogBanho: pdvFl_(c, 'fogBanho'), fogPdv: pdvFl_(c, 'fogPdv') } };
  if (eu) { r.vende = eu.vende; if (pdvFl_(c, 'metaDia')) r.dia = eu.dia; if (pdvFl_(c, 'metaMes')) r.mes = eu.mes; if (pdvFl_(c, 'parciais')) r.parciais = eu.parciais; if (pdvFl_(c, 'rank')) r.rank = eu.rank; } if (pdvFl_(c, 'metaPosto')) r.posto = T.posto;
  if (pdvFl_(c, 'colegas') && grupoDe_(p) !== 'lider' && verColega_(posto)[String(p.codigo).toLowerCase()] === true) r.colegas = pdvOperadores_(c).filter(function (o) { return T.p[o.codigo]; }).map(function (o) { var m = T.p[o.codigo].mes; return { nome: String(o.nome).split(' ').slice(0, 2).join(' '), eu: String(o.codigo) === String(p.codigo), comb: m.comb.v, mix: m.mix.v }; }).filter(function (x) { return x.eu || x.comb > 0.004 || x.mix > 0.004; }).sort(function (a, b) { return b.mix - a.mix; });
  return r;
}
/** 1.12.2: último relatório de vendas que subiu no Parciais: até que dia e hora vão as vendas (ate) e quando o arquivo subiu (em). */
function pdvUlt_(o) {
  var m = null; Object.keys(o || {}).forEach(function (k) { var d = o[k]; Object.keys(d.parciais || {}).forEach(function (q) { var x = d.parciais[q], a = d.data + 'T' + String(x.h || '00:00').slice(0, 5); if (!m || a > m.ate) m = { ate: a, em: x.em || '' }; }); });
  if (m) { var t = m.em ? new Date(m.em) : null; m.em = t && !isNaN(t.getTime()) ? Utilities.formatDate(t, 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss").slice(0, 16) : ''; } return m;
}
/* ---------- 1.12.2: acessos ao PDV e ranking dos caixas (só quantidades, nenhum valor em R$) ---------- */
var ABA_ACE = 'AcessosPdv', CAB_ACE = ['Quando', 'Codigo', 'Nome', 'Aparelho', 'Versao'];
function pdvAcesso_(b, p) { var de = { cel: 'celular', pc: 'computador', banho: 'painel do Banho' }[b.de] || ''; aba_(ABA_ACE, CAB_ACE).appendRow([agora_().slice(0, 19), String(p.codigo), String(p.nome), de, String(b.v || '').replace(/[^\d.]/g, '').slice(0, 12)]); return { ok: true }; }
function pdvAcessos_(mes) {
  var sh = aba_(ABA_ACE, CAB_ACE), n = sh.getLastRow(); if (n < 2) return []; var tz = 'America/Recife';
  return sh.getRange(2, 1, n - 1, 4).getValues().map(function (r) { return { em: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, "yyyy-MM-dd'T'HH:mm:ss") : String(r[0]), codigo: String(r[1]), nome: String(r[2]), de: String(r[3]) }; }).filter(function (x) { return x.em.slice(0, 7) === mes; });
}
/** Ranking do mês. uso = vezes que abriu (intervalo de 10 min ou mais); faltas e canc = média por turno (quem trabalha mais não perde por isso); baixas = vendas recebidas nas fitas. */
function pdvRank_(mes, c) {
  var ops = pdvOperadores_(c), P = {}, tol = c.tol > 0 ? Number(c.tol) : 1, canAte = '', temCanc = false;
  var dono = function (n) { var l = ops.filter(function (o) { return mesmoNome_(o.nome, n); }); return l.length === 1 ? l[0] : null; }, pes = function (o) { return P[o.codigo] = P[o.codigo] || { codigo: String(o.codigo), nome: String(o.nome).split(' ').slice(0, 2).join(' '), turnos: 0, faltas: 0, canc: 0, baixas: 0, fitas: 0, uso: 0, ult: '' }; };
  var F = pdvLer_('pdv').filter(function (d) { return d.operador && d.status !== 'EXCLUIDO' && String(d.data).slice(0, 7) === mes; }), porFita = {}, visto = {};
  F.forEach(function (d) { porFita[d.data + '|' + Number(d.cod)] = d; });
  pdvLer_('mov').forEach(function (m) { if (m.tipo !== 'CAIXA' || m.origem === 'RAPIDO' || String(m.data).slice(0, 7) !== mes) return; var d = porFita[m.data + '|' + Number(m.cod)], o = d ? d.operador : dono(m.nome); if (!o) return; var x = pes(o); x.turnos++; visto[m.data + '|' + Number(m.cod)] = 1; if (Number(m.sf) <= -tol) x.faltas++; });
  F.forEach(function (d) { var x = pes(d.operador), q = (d.formas || []).reduce(function (s, f) { return s + (Number(f.qtd) || 0); }, 0); if (!visto[d.data + '|' + Number(d.cod)]) { x.turnos++; if (d.val && Number(d.val.sf) <= -tol) x.faltas++; } if (q) { x.baixas += q; x.fitas++; } });
  pdvLer_('rel').forEach(function (r) { if (r.id.indexOf('canc-' + mes) !== 0) return; temCanc = true; var dia = r.id.slice(5); if (dia > canAte) canAte = dia; (r.linhas || []).forEach(function (l) { var o = dono(l[5]); if (o && P[o.codigo]) P[o.codigo].canc++; }); });
  var A = pdvAcessos_(mes), ant = {}; A.sort(function (a, b) { return a.em < b.em ? -1 : 1; }).forEach(function (a) { var x = P[a.codigo], t = new Date(a.em + '-03:00').getTime(); if (!x) return; if (!ant[a.codigo] || t - ant[a.codigo] >= 600000) { x.uso++; ant[a.codigo] = t; } x.ult = a.em; });
  var L = Object.keys(P).map(function (k) { return P[k]; }), pos = function (k, v, ok) { if (!ok) return; L.forEach(function (x) { var meu = v(x); x.p[k] = 1 + L.filter(function (y) { return v(y) > meu + 1e-9; }).length; }); }; L.forEach(function (x) { x.p = {}; });
  pos('uso', function (x) { return x.uso; }, L.some(function (x) { return x.uso; })); pos('faltas', function (x) { return -x.faltas / x.turnos; }, L.length > 0); pos('canc', function (x) { return -x.canc / x.turnos; }, temCanc); pos('baixas', function (x) { return x.baixas; }, L.some(function (x) { return x.baixas; }));
  L.forEach(function (x) { x.pts = Object.keys(x.p).reduce(function (s, k) { return s + x.p[k]; }, 0); }); L.forEach(function (x) { x.geral = 1 + L.filter(function (y) { return y.pts < x.pts; }).length; });
  L.sort(function (a, b) { return a.geral - b.geral || (a.nome < b.nome ? -1 : 1); }); return { mes: mes, em: agora_().slice(0, 16), canc_ate: canAte, lista: L };
}
/** 1.12.2: jeito do comprovante da soma (fonte, tamanho, espaços). Só gerente e administrador; vale para todos os caixas. */
function pdvCupom_(b, p, quem) {
  if (!p.admin && !ehGerente_(p) && nivel_(p) !== 'GERENCIAR') return { ok: false, erro: 'Só o gerente muda o comprovante.' };
  var x = b.cup || {}, n = function (v, a, z, pd) { v = Number(v); return isFinite(v) ? Math.max(a, Math.min(z, v)) : pd; }, c = pdvCfg_(); delete c.id;
  c.cup = { f: ['arial', 'courier', 'times'].indexOf(x.f) >= 0 ? x.f : 'arial', b: x.b ? 1 : 0, t: n(x.t, 60, 160, 100), e: n(x.e, 90, 220, 100), topo: n(x.topo, 0, 10, 0), meio: n(x.meio, 0, 10, 0), fim: n(x.fim, 0, 15, 0), min: n(x.min, 8.5, 25, 8.5), cols: n(x.cols, 0, 3, 0) };
  var g = salvar_([{ col: 'cfg', id: 'pdv', data: c }], quem, true, false); if (!g.ok) return g; log_(quem, 'pdvCupom', JSON.stringify(c.cup)); return { ok: true, cup: c.cup };
}
/** Operador: só a própria posição. Os outros não aparecem. */
function pdvMeuRank_(p, c) {
  var mes = agora_().slice(0, 7), cc = CacheService.getScriptCache(), ck = 'pdvrank_' + mes, R = null, s = cc.get(ck); if (s) try { R = JSON.parse(s); } catch (e) { }
  if (!R) { R = pdvRank_(mes, c); try { s = JSON.stringify(R); if (s.length < 95000) cc.put(ck, s, 600); } catch (e) { } }
  var eu = R.lista.filter(function (x) { return x.codigo === String(p.codigo); })[0]; return { ok: true, mes: mes, em: R.em, canc_ate: R.canc_ate, de: R.lista.length, eu: eu || null };
}
/** Gerente: ranking com nomes e a lista de acessos do mês. */
function pdvRankGer_(b) { var mes = /^20\d{2}-\d{2}$/.test(String(b.mes || '')) ? b.mes : agora_().slice(0, 7), R = pdvRank_(mes, pdvCfg_()); R.ok = true; R.acessos = pdvAcessos_(mes).sort(function (a, b) { return a.em < b.em ? 1 : -1; }).slice(0, 1500); return R; }
/** 1.12.2: quem vê a venda dos colegas. A marcação fica só no cadastro do Parciais (cfg.verColega); aqui lê de lá e, ao mudar, pede ao servidor do Parciais para gravar. */
function verColega_(posto) { var cc = CacheService.getScriptCache(), k = 'vercol_' + posto, s = cc.get(k); if (s) try { return JSON.parse(s); } catch (e) { }
  var l = luLinhasParciais_('Config').rows.filter(function (r) { return String(r[0]) === String(posto); })[0], o = {}; try { o = JSON.parse(l[1]).verColega || {}; } catch (e) { } cc.put(k, JSON.stringify(o), 60); return o; }
function verColegaLista_() { var c = pdvCfg_(), po = String(c.posto || '16'), M = verColega_(po), cf = (luCfgs_()[po] || {}).colaboradores || []; return { ok: true, lista: pdvOperadores_(c).filter(function (o) { var k = cf.filter(function (x) { return x.cod === o.codigo; })[0]; return !k || grupoDe_({ perfis: luPerfis_('', k.funcao) }) !== 'lider'; }).map(function (o) { var v = M[String(o.codigo).toLowerCase()]; return { codigo: o.codigo, nome: o.nome, ve: v === undefined ? null : v }; }) }; }
function verColegaMuda_(b) { var po = String(pdvCfg_().posto || '16'), u = parciaisUrl_(); if (!u) return { ok: false, erro: 'Não achei o endereço do Parciais.' }; var j;
  try { j = JSON.parse(UrlFetchApp.fetch(u, { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ action: 'verColegaSalvar', tok: b.tok, posto: po, codigo: String(b.codigo || ''), valor: b.valor === true ? true : b.valor === false ? false : null }), muteHttpExceptions: true, followRedirects: true }).getContentText()); } catch (e) { return { ok: false, erro: 'O Parciais não respondeu. Tente de novo.' }; }
  if (!j || !j.ok) return { ok: false, erro: (j && j.erro) || 'O Parciais não salvou.' }; CacheService.getScriptCache().remove('vercol_' + po); return verColegaLista_(); }
function pdvMais_(iso, min) { var d = Utilities.parseDate(String(iso).slice(0, 19), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss"); return Utilities.formatDate(new Date(d.getTime() + min * 60000), 'America/Recife', "yyyy-MM-dd'T'HH:mm:ss"); }
function pdvAte_(d) { return d.janela || d.enviado_em ? pdvMais_(d.janela || d.enviado_em, PDV_VER_MIN) : ''; }
function pdvAjAte_(d) { return d.enviado_em ? pdvMais_(String(d.janela || d.enviado_em).slice(0, 10) + 'T12:00:00', 1440).slice(0, 10) + 'T' + PDV_AJ_HORA + ':00' : ''; }
/** Gerente/administrador: exclui (some das telas e sai dos caixas, mas fica guardado no histórico) ou restaura. */
function pdvExcluir_(b, p, quem) {
  var d = pdvLer_('pdv').filter(function (x) { return x.id === String(b.id); })[0]; if (!d) return { ok: false, erro: 'Fechamento não encontrado.' };
  var id = d.id, ops = []; delete d.id;
  if (b.restaurar) { if (d.status !== 'EXCLUIDO') return { ok: true }; if (pdvLer_('pdv').some(function (x) { return x.id !== id && x.status !== 'EXCLUIDO' && x.data === d.data && Number(x.cod) === Number(d.cod); })) return { ok: false, erro: 'Já existe outro fechamento desse turno.' };
    d.status = d.status_antes || 'ENVIADO'; d.restaurado_em = agora_(); d.restaurado_por = quem; if (d.mov_antes) { var m = d.mov_antes, mi = m.id; delete m.id; if (!pdvLer_('mov').some(function (x) { return x.data === d.data && Number(x.cod) === Number(d.cod); })) ops.push({ col: 'mov', id: mi, data: m }); delete d.mov_antes; } }
  else { if (d.status === 'EXCLUIDO') return { ok: true }; var mv = pdvLer_('mov').filter(function (x) { return x.origem === 'PDV' && x.pdv_id === id; })[0]; if (mv) { d.mov_antes = mv; ops.push({ col: 'mov', id: mv.id, data: null }); }
    d.status_antes = d.status; d.status = 'EXCLUIDO'; d.excluido_em = agora_(); d.excluido_por = quem; d.excluido_motivo = String(b.motivo || '').slice(0, 300); }
  ops.push({ col: 'pdv', id: id, data: d }); var g = salvar_(ops, quem, true, false); if (g.ok) log_(quem, b.restaurar ? 'pdvRestaurar' : 'pdvExcluir', id + ' ' + (b.motivo || '')); return g;
}
/** 1.10.0: conferência do gerente. Só mexe na situação e na conferência; os valores do operador não mudam. status: CONFERIDO, DEVOLVIDO ou ENVIADO (reabrir). */
function pdvConferir_(b, quem) {
  var st = String(b.status || ''); if (['CONFERIDO', 'DEVOLVIDO', 'ENVIADO'].indexOf(st) < 0) return { ok: false, erro: 'Situação inválida.' };
  var d = pdvLer_('pdv').filter(function (x) { return x.id === String(b.id); })[0]; if (!d) return { ok: false, erro: 'Fechamento não encontrado.' };
  if (d.status === 'EXCLUIDO') return { ok: false, erro: 'Este fechamento foi excluído.' };
  if (d.status === 'RECEBIDO') return { ok: false, erro: 'O operador ainda não enviou este fechamento.' };
  if (st === 'CONFERIDO' && d.status === 'DEVOLVIDO') return { ok: false, erro: 'Está com o operador para corrigir. Espere ele reenviar ou reabra a conferência.' };
  var mot = String(b.motivo || '').trim().slice(0, 400); if (st === 'DEVOLVIDO' && !mot) return { ok: false, erro: 'Escreva o que o operador precisa corrigir.' };
  var id = d.id, em = agora_(), it = {}; delete d.id;
  Object.keys(b.itens || {}).slice(0, 12).forEach(function (k) { var v = b.itens[k]; if (/^[a-z]{2,8}$/.test(k) && (v === 'ok' || v === 'ruim')) it[k] = v; });
  if (st === 'CONFERIDO' && Object.keys(it).some(function (k) { return it[k] === 'ruim'; })) return { ok: false, erro: 'Há item marcado como errado.' };
  var hist = ((d.conf || {}).hist || []).concat([{ em: em, por: quem, st: st, mot: mot }]).slice(-15);
  d.conf = { itens: it, obs: b.obs != null ? String(b.obs).slice(0, 300) : (d.conf || {}).obs || '', hist: hist };
  d.status = st; d.motivo = st === 'DEVOLVIDO' ? mot : ''; d[st.toLowerCase() + '_em'] = st === 'ENVIADO' ? d.enviado_em || em : em;
  if (st === 'CONFERIDO') d.conferido_por = quem; else { delete d.conferido_por; delete d.conferido_em; }
  var g = salvar_([{ col: 'pdv', id: id, data: d }], quem, true, false); if (g.ok) log_(quem, 'pdvConferir', id + ' ' + st + (mot ? ': ' + mot : '')); return g;
}
/** 1.10.0: fechamentos de um período (até 62 dias), inclusive os já conferidos que o app não recebe mais. */
function pdvHistorico_(b) {
  var de = String(b.de || ''), ate = String(b.ate || ''), re = /^20\d{2}-\d{2}-\d{2}$/; if (!re.test(de) || !re.test(ate)) return { ok: false, erro: 'Período inválido.' };
  if ((new Date(ate) - new Date(de)) / 86400000 > 62) return { ok: false, erro: 'Escolha no máximo 2 meses.' };
  return { ok: true, lista: pdvLer_('pdv').filter(function (d) { return d.data >= de && d.data <= ate && d.status !== 'EXCLUIDO'; }) };
}
/** Histórico do que foi apagado no app (só gerente e administrador). */
function apagadosListar_() { var sh = aba_(ABA_APAGADOS, CAB_APAGADOS), n = sh.getLastRow(); if (n < 2) return { ok: true, lista: [] }; var q = Math.min(150, n - 1);
  return { ok: true, lista: sh.getRange(n - q + 1, 1, q, 5).getValues().reverse().filter(function (r) { return r[0] !== 'cfg' && r[0] !== 'fq'; }).map(function (r) { var x = {}; try { x = JSON.parse(r[4]); } catch (e) { } return { col: String(r[0]), id: String(r[1]), em: String(r[2]), por: String(r[3]), data: x.data || '', nome: x.nome || (x.operador || {}).nome || x.historico || x.texto || '', valor: x.sf != null ? x.sf : x.valor != null ? x.valor : null, cod: x.cod || null }; }) }; }
function pdvAberto_(d) { return d.status === 'RECEBIDO' || d.status === 'DEVOLVIDO' || (d.status === 'ENVIADO' && !d.concluido_por && agora_().slice(0, 19) <= pdvAte_(d)); }
function pdvVisao_(d) {
  if (d.status === 'EXCLUIDO') return { id: d.id, data: d.data, cod: d.cod, status: 'EXCLUIDO', val: {}, enviado_em: d.enviado_em || d.recebido_em, aberto: false };   // o operador só sabe que foi excluído
  var aj = pdvAjAte_(d), pode = !!aj && agora_().slice(0, 19) <= aj, extra = { ver_ate: pdvAte_(d), ajuste_ate: pode ? aj : '', aberto: pdvAberto_(d) };
  if (extra.aberto) { var c = JSON.parse(JSON.stringify(d)); delete c.conf; for (var k in extra) c[k] = extra[k]; return c; }
  return { id: d.id, data: d.data, cod: d.cod, status: d.status, val: { sf: d.val && d.val.sf }, mensagem: d.mensagem || '', enviado_em: d.enviado_em, n_ajustes: (d.ajustes || []).length, ajustes: pdvFl_(pdvCfg_(), 'verAjustes') ? (d.ajustes || []).map(function (a) { return { id: a.id, tipo: a.tipo, texto: a.texto || '', de: a.de, para: a.para, valor: a.valor, venda: a.venda || '', forma_de: a.forma_de || '', forma_para: a.forma_para || '', fotos: (a.fotos || []).length, audio: a.audio ? 1 : 0, feito: a.feito || '', feito_em: a.feito_em || '', depois: a.depois || '' }; }) : [], conversa: d.conversa || [], ver_ate: extra.ver_ate, ajuste_ate: extra.ajuste_ate, aberto: false };
}
function pdvArqs_(d) { var o = {}, add = function (l) { (l || []).forEach(function (f) { if (f && f.asset) o[f.asset] = 1; }); };
  add(d.fotos); add(d.assinada); add(d.arquivos); (d.despesas || []).forEach(function (x) { add(x.fotos); }); (d.cheques || []).forEach(function (x) { add(x.fotos); }); (d.ajustes || []).forEach(function (x) { add(x.fotos); add([x.audio]); }); return o; }
function pdvAcao_(b, p) {
  var c = pdvCfg_(); pdvRegras_(c); if (b.action === 'pdvMeta') return pdvMeta_(p, c);   // cada um só vê a própria meta
  if (!pdvPode_(p, c)) return { ok: false, erro: 'SEM_ACESSO', msg: 'O PDV Fechamento é para os operadores de caixa. Peça ao gerente para liberar o seu código.' };
  var quem = p.nome + ' (' + p.codigo + ')';
  if (b.action === 'pdvLista') return { ok: true, versao: VERSAO, chefe: !!p.admin || ehGerente_(p) || nivel_(p) === 'GERENCIAR', pc: pdvPc_(p, b.pc), desp: pdvFl_(c, 'despCalc') ? pdvSomas_(p).desp : [], pessoa: { codigo: p.codigo, nome: p.nome }, recados: pdvFl_(c, 'recados') ? pdvRecs_(p) : [], somas: pdvFl_(c, 'somar') ? pdvSomas_(p).formas : [], cofre: pdvFl_(c, 'cofre') ? pdvCofreMeus_(p) : [], cfg: { fl: c.fl || {}, ver_min: PDV_VER_MIN, aj_hora: PDV_AJ_HORA, campos: c.campos || {}, cup: c.cup || null, def: c.def || {}, formas: pdvFormas_([]), tol: c.tol || 1 }, agora: agora_().slice(0, 19), lista: pdvMeus_(p).slice(0, 12).map(pdvVisao_) };
  if (b.action === 'pdvCupom') return pdvCupom_(b, p, quem);
  if (b.action === 'pdvAcesso') return pdvFl_(c, 'regAcesso') ? pdvAcesso_(b, p) : { ok: true };
  if (b.action === 'pdvRank') return pdvFl_(c, 'rankCx') ? pdvMeuRank_(p, c) : { ok: true, eu: null };
  if (b.action === 'pdvArquivo') return pdvArquivo_(b, quem, ehGerente_(p) || nivel_(p) === 'GERENCIAR');
  if (b.action === 'pdvSenha') { var es = pdvSenha_(p, b.senha); return es ? { ok: false, erro: es, senha: true } : { ok: true }; }
  if (b.action === 'pdvSomas') return { ok: true, somas: pdvSomas_(p).formas };
  if (b.action === 'pdvSoma') return pdvFl_(c, 'somar') ? pdvSoma_(b, p, quem) : { ok: false, erro: 'O gerente desligou as somas adiantadas.' };
  if (b.action === 'pdvDespesa') return pdvFl_(c, 'despCalc') ? pdvDespesa_(b, p, quem) : { ok: false, erro: 'O gerente desligou a despesa pela calculadora.' };
  if (b.action === 'pdvGuarda') return pdvGuarda_(b, p, quem);
  if (b.action === 'pdvCaixas') return pdvFl_(c, 'calcCel') ? pdvCaixas_() : { ok: true, caixas: [] };
  if (b.action === 'pdvCofre') return pdvFl_(c, 'cofre') ? pdvCofre_(b, p, quem) : { ok: false, erro: 'O gerente desligou os lançamentos do cofre.' };
  if (b.action === 'pdvVisto') return pdvVisto_(b, p, quem);
  if (b.action === 'pdvBaixar') { var id = String(b.id || ''); return pdvMeus_(p).some(function (d) { return pdvAberto_(d) && (pdvArqs_(d)[id] || (d.rasc && pdvArqs_(d.rasc)[id])); }) || pdvSomas_(p).desp.some(function (x) { return x.fotos.some(function (f) { return f.asset === id; }); }) || pdvRecs_(p).some(function (x) { return x.arquivos.some(function (f) { return f.asset === id; }); }) ? arquivoBaixar_(id) : { ok: false, erro: 'Arquivo não encontrado nos seus fechamentos.' }; }
  if (b.action === 'pdvEnviar') { if (pdvFl_(c, 'senhaEnvio')) { var ev = pdvSenha_(p, b.senha); if (ev) return { ok: false, erro: ev, senha: true }; } return pdvEnviar_(b, p, quem); }
  if (b.action === 'pdvBanho') return pdvFl_(c, 'banhoPdv') ? pdvBanho_(b, p) : { ok: true, turno: null };
  if (b.action === 'pdvAjuste') return pdvAjuste_(b, p, quem);
  if (b.action === 'pdvConversa') return pdvFl_(c, 'conversa') ? pdvConversa_(b, p, quem, false) : { ok: false, erro: 'A conversa está desligada.' };
  if (b.action === 'pdvSubir') return pdvSubir_(b, p, quem, c);
  return { ok: false, erro: 'Ação desconhecida: ' + b.action };
}
/** 1.14.0: fichas do app do Banho no turno da própria pessoa (mesmo nome, abertura mais perto, até 5 h). Lê com a sessão de leitura do servidor e devolve só o turno dela. qtd null = EVO ainda não lido nem informado. */
function pdvBanho_(b, p) {
  var data = String(b.data || ''), ab = String(b.abertura || '').slice(0, 5); if (!/^20\d{2}-\d{2}-\d{2}$/.test(data)) return { ok: false, erro: 'Data inválida.' };
  var cc = CacheService.getScriptCache(), ck = 'pdvbanho_' + p.codigo + '_' + data + '_' + ab, em = cc.get(ck); if (em) return JSON.parse(em);
  var dia = function (n) { return new Date(Date.parse(data + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10); }, r = subBanho_({ so: 'opnf', de: dia(-1), ate: dia(1) }), o = r && r.banhoOpnf;
  if (!o || o.erro || !o.turnos) return { ok: false, erro: 'BANHO', msg: (o && o.erro) || (r && r.erro) || 'O app do Banho não respondeu.' };
  var nm = function (s) { return nomeN_(s).split(' ').filter(function (x) { return x.length > 2; }); }, eu = nm(p.nome), min = function (d, h) { return Date.parse(d + 'T' + (h || '00:00').slice(0, 5) + ':00Z') / 60000; }, m0 = min(data, ab);
  var t = o.turnos.filter(function (x) { if (x.cod) return String(x.cod).toLowerCase() === String(p.codigo).toLowerCase(); return [x.nome, x.caixa].some(function (n) { var q = nm(n); return q.length && eu.length && q[0] === eu[0] && (q.length < 2 || eu.length < 2 || q.slice(1).some(function (z) { return eu.indexOf(z) >= 0; })); }); })
    .map(function (x) { return { d: Math.abs(min(x.d, x.abertura) - m0), t: x }; }).filter(function (x) { return x.d <= 300 || (!ab && x.t.d === data); }).sort(function (x, y) { return x.d - y.d; })[0];
  if (!t) return { ok: true, turno: null }; t = t.t; var e = t.evo || { pichilau: null, pagas: [] };
  /* uma OPNF do B2Click pode levar muitas fichas do app: n = quantas OPNF, app = fichas dentro delas */
  var i0 = min(t.d, t.abertura) - (t.migIn ? 720 : 5), f0 = t.fechamento ? min(t.d, t.fechamento) : min(t.d, t.abertura) + 960; if (f0 < min(t.d, t.abertura)) f0 += 1440;
  var ap = (o.opnf || []).filter(function (x) { var h = min(x.d, x.hora); return !x.paga && (x.op ? x.op === t.op : x.nome === t.nome) && h >= i0 && h <= f0 + 5; });
  var out = { ok: true, turno: { abertura: t.abertura, fechamento: t.fechamento, mig: (t.migIn || 0) + (t.migOut || 0), fichas: [{ k: 'P', nome: 'FICHA DE BANHO - PICHILAU+', qtd: e.pichilau, n: ap.length, app: ap.reduce(function (s, x) { return s + (Number(x.qtd) || 0); }, 0) }].concat((e.pagas || []).map(function (x) { return { k: String(Math.floor(Number(x.valor))), nome: x.nome, qtd: x.evo }; })) } };
  if (out.turno.fichas.every(function (x) { return x.qtd != null; })) cc.put(ck, JSON.stringify(out), 60); return out;
}
function pdvArquivo_(b, quem, chefe) {
  var mime = String(b.mime || '').split(';')[0]; if (!(chefe && /^video\/(mp4|webm|quicktime|3gpp)$/.test(mime)) && !/^(application\/pdf|image\/(jpeg|png|webp)|audio\/(webm|mp4|ogg|mpeg|aac|x-m4a))$/.test(mime)) return { ok: false, erro: 'Tipo de arquivo não aceito (' + mime + ').' };
  if (!b.b64) return { ok: false, erro: 'Arquivo vazio.' };
  var by = Utilities.base64Decode(b.b64); var lim = chefe ? 25 : 12; if (by.length > lim * 1024 * 1024) return { ok: false, erro: 'Arquivo maior que ' + lim + ' MB.' };
  var ext = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/3gpp': '3gp' }[mime] || 'm4a';
  var f = pasta_().createFile(Utilities.newBlob(by, mime, String(b.nome || 'PDV').replace(/[\\\/:*?"<>|]/g, '-').slice(0, 120) + '.' + ext)); f.setDescription('PDV Fechamento: enviado por ' + quem + ' em ' + agora_());
  return { ok: true, id: f.getId() };
}
var PDV_NUM = ['suprimento', 'dinheiro', 'trocos', 'sangrias', 'retiradas', 'liquido', 'informado', 'sf'];
var PDV_OPC = { dinheiro: 1, liquido: 1, retiradas: 1 };   // campos que o gerente liga ou não em ⚙
function pdvConfere_(d, exige) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(String(d.data || ''))) return 'Confira a data de abertura do turno.';
  var dif = (new Date(d.data + 'T12:00:00Z').getTime() - Date.now()) / 86400000; if (dif > 1.5 || dif < -40) return 'A data ' + d.data.split('-').reverse().join('/') + ' parece errada. Confira na fita.';
  if (!/^\d{3,6}$/.test(String(d.cod || ''))) return 'Confira o número do turno.';
  var v = d.val || {}; for (var i = 0; i < PDV_NUM.length; i++) { var x = v[PDV_NUM[i]]; if (x == null && (!exige || PDV_OPC[PDV_NUM[i]])) continue; if (typeof x !== 'number' || !isFinite(x) || Math.abs(x) > 9999999) return 'Confira os valores do movimento em dinheiro.'; }
  return '';
}
function pdvLer_(col) { return lerAba_(col).map(function (r) { try { var x = JSON.parse(r[2]); x.id = String(r[0]); return x; } catch (e) { return {}; } }); }
/** Pré-lança (ou atualiza) o caixa no Fechamento, origem PDV. Devolve as gravações; põe d.mov_id. */
function pdvMov_(d, id, nome, ant) {
  /* 1.12.0: dia já enviado no Forms (ou anterior ao último enviado): guarda o fechamento e os anexos, sem criar nem mudar caixa na conferência */
  delete d.so_registro; if (pdvFl_(pdvCfg_(), 'formsReg') && pdvLer_('dia').some(function (x) { return x.forms_em && String(x.id) >= d.data; })) { d.so_registro = true; var ja = pdvLer_('mov').filter(function (m) { return m.data === d.data && m.tipo === 'CAIXA' && m.origem !== 'RAPIDO' && (m.pdv_id === id || Number(m.cod) === Number(d.cod)); })[0]; if (ja) d.mov_id = ja.id; else delete d.mov_id; return []; }
  var v = d.val, movs = pdvLer_('mov'), ops = [], em = agora_(), n2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; }, novo = { sangria: n2(v.sangrias), informado: n2(v.informado), suprimento: n2(v.suprimento), sf: n2(v.sf) };
  var doDia = movs.filter(function (m) { return m.data === d.data && m.tipo === 'CAIXA'; }), igual = doDia.filter(function (m) { return Number(m.cod) === Number(d.cod) && m.origem !== 'RAPIDO'; })[0], meu = ant ? movs.filter(function (m) { return m.origem === 'PDV' && m.pdv_id === ant.id; })[0] : null;
  var nomes = nomeN_(nome).split(' '), curto = nomes.slice(0, 2).join(' ');
  /* 1.12.0: print já lançado com o número do turno diferente: mesma pessoa e os mesmos valores = é o mesmo caixa */
  if (!igual || igual.origem === 'PDV') { var vb = function (m, k) { return n2(m[k + '_pdv'] == null ? m[k] : m[k + '_pdv']); }, pr = doDia.filter(function (m) { return m.origem !== 'PDV' && m.origem !== 'RAPIDO' && nomeN_(m.nome).split(' ')[0] === nomes[0] && (novo.sangria || novo.informado || novo.suprimento) && ['sangria', 'informado', 'suprimento'].every(function (k) { return vb(m, k) === novo[k]; }); })[0]; if (pr) { if (igual && (!meu || meu.id !== igual.id)) ops.push({ col: 'mov', id: igual.id, data: null }); igual = pr; } }
  if (meu && igual && igual.id !== meu.id) { ops.push({ col: 'mov', id: meu.id, data: null }); meu = null; }
  if (meu || (igual && igual.origem === 'PDV')) { var m = meu || igual, x = JSON.parse(JSON.stringify(m)); delete x.id; ['sangria', 'informado', 'suprimento', 'sf'].forEach(function (k) { x[k] = n2(novo[k] + (Number(m[k]) || 0) - (m[k + '_pdv'] == null ? Number(m[k]) || 0 : Number(m[k + '_pdv']))); x[k + '_pdv'] = novo[k]; }); x.cod = Number(d.cod); x.data = d.data; x.turno = d.turno || null; x.inicio = d.abertura || ''; x.pdv_id = id; x.alterado_em = em; ops.push({ col: 'mov', id: m.id, data: x }); d.mov_id = m.id; }
  else if (igual) { d.mov_id = igual.id; }   // o print do B2Click já foi lançado: não mexe
  else { var mid = d.data + '-pdv' + d.cod, ord = Math.max.apply(null, [0].concat(movs.filter(function (m) { return m.data === d.data; }).map(function (m) { return Number(m.ordem) || 0; }))) + 1;
    ops.push({ col: 'mov', id: mid, data: { data: d.data, ordem: ord, tipo: 'CAIXA', cod: Number(d.cod), turno: d.turno || null, inicio: d.abertura || '', nome: curto, transacao: 'Sangria/Deposito/VR. Infor.', sf: novo.sf, sangria: novo.sangria, informado: novo.informado, suprimento: novo.suprimento, sf_pdv: novo.sf, sangria_pdv: novo.sangria, informado_pdv: novo.informado, suprimento_pdv: novo.suprimento, origem: 'PDV', pdv_id: id, criado_em: em } }); d.mov_id = mid;
    doDia.forEach(function (m) { if (m.origem === 'RAPIDO' && ((m.cod && Number(m.cod) === Number(d.cod)) || (!m.cod && nomeN_(m.nome).split(' ')[0] === nomes[0]))) ops.push({ col: 'mov', id: m.id, data: null }); }); }
  return ops;
}
/** Grava o fechamento do operador e já deixa o caixa pré-lançado (origem PDV) no Fechamento de Caixa. */
function pdvEnviar_(b, p, quem) {
  var d = b.doc || {}, ruim = pdvConfere_(d, true); if (ruim) return { ok: false, erro: ruim };
  var todos = pdvLer_('pdv');
  var ant = b.corrige ? todos.filter(function (x) { return x.id === String(b.corrige); })[0] : null;
  if (b.corrige && (!ant || String(ant.operador.codigo) !== String(p.codigo))) return { ok: false, erro: 'Não achei o fechamento para corrigir.' };
  var outro = todos.filter(function (x) { return x.id && x.status !== 'EXCLUIDO' && x.data === d.data && Number(x.cod) === Number(d.cod) && (!ant || x.id !== ant.id); })[0];
  if (outro) { if (String(outro.operador.codigo) !== String(p.codigo)) return { ok: false, erro: 'O turno ' + d.cod + ' já está com outro operador. Confira o número na fita ou fale com o gerente.' }; if (ant) return { ok: false, erro: 'Você já enviou o turno ' + d.cod + ' nesse dia.' }; ant = outro; }
  if (ant && ant.status === 'EXCLUIDO') return { ok: false, erro: 'O gerente excluiu esse fechamento. Envie um novo.' };
  if (ant && ant.concluido_por && ant.status !== 'DEVOLVIDO') return pdvJunta_(ant, d, quem);
  var ass = String(d.assinado_em || '').slice(0, 19), agr = agora_().slice(0, 19); if (!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(ass) || ass > agr) ass = '';   // hora em que assinou no aparelho (fila sem internet)
  if (ant && ant.status === 'CONFERIDO') return { ok: false, erro: 'O gerente já validou esse turno. Fale com ele para corrigir.' };
  if (ant && !pdvAberto_(ant) && !(ass && ant.status === 'ENVIADO' && ass <= pdvAte_(ant))) return { ok: false, erro: 'Já passaram os ' + PDV_VER_MIN + ' minutos para corrigir. Use "Acrescentar ajuste" ou fale com o gerente.' };
  var id = ant ? ant.id : d.data + '-' + d.cod + '-' + Utilities.getUuid().slice(0, 6), em = agora_();
  ['id', 'ver_ate', 'ajuste_ate', 'aberto', 'mensagem', 'motivo', 'n_ajustes', 'conversa', 'conv_op', 'conv_ger'].forEach(function (k) { delete d[k]; });
  d.assinado = pdvFl_(pdvCfg_(), 'senhaEnvio') ? 'senha' : 'caixa'; d.operador = { codigo: String(p.codigo), nome: p.nome }; d.status = 'ENVIADO'; d.enviado_em = em; d.vezes = ant && ant.enviado_em ? (ant.vezes || 1) + 1 : 1; if (ant && ant.enviado_em) d.primeiro_envio = ant.primeiro_envio || ant.enviado_em;
  d.janela = ant && ant.status === 'ENVIADO' ? ant.janela || ant.enviado_em : ass || em;   // corrigir dentro dos 10 min não ganha mais 10
  d.arquivos = ant && ant.arquivos || []; if (ant && ant.recebido_em) { d.recebido_em = ant.recebido_em; d.recebido_por = ant.recebido_por; d.recebido_de = ant.recebido_de; } if (ant && ant.mensagem) d.mensagem = ant.mensagem; if (ant) ['conversa', 'conv_op', 'conv_ger'].forEach(function (k) { if (ant[k] !== undefined) d[k] = ant[k]; });
  /* o que o gerente já tratou (despesa lançada, ajuste feito, cheque levado) continua tratado quando o operador corrige */
  ['despesas', 'cheques', 'ajustes'].forEach(function (k) { (d[k] || []).forEach(function (x) { delete x.feito; delete x.feito_em; var y = ant ? (ant[k] || []).filter(function (z) { return z.id === x.id; })[0] : null; if (y && y.feito) { x.feito = y.feito; x.feito_em = y.feito_em || ''; } }); });
  if (ant) (ant.ajustes || []).forEach(function (y) { if (y.depois && !(d.ajustes || []).some(function (x) { return x.id === y.id; })) (d.ajustes = d.ajustes || []).push(y); });
  var ops = pdvMov_(d, id, p.nome, ant); ops.push({ col: 'pdv', id: id, data: d }); var us = pdvSomasUsadas_((d.pre_ids || []).concat((d.despesas || []).map(function (x) { return x.id; })), p); if (us) ops.push(us);
  var g = salvar_(ops, quem, false, false); if (!g.ok) return g; log_(quem, 'pdvEnviar', d.data + ' turno ' + d.cod + ' sf ' + d.val.sf + (ant ? ' (correção)' : ''));
  return { ok: true, id: id };
}
/** Ajuste esquecido: o operador acrescenta (não vê nem muda o resto) até 08:00 do dia seguinte. */
/** 1.15.0: conversa dentro do fechamento, entre o operador e quem confere. Nada é apagado. lida: só marca que viu. */
function pdvConversa_(b, p, quem, ger) {
  var lk = LockService.getScriptLock(); lk.waitLock(20000); reler_();
  try {
    var d = (ger ? pdvLer_('pdv') : pdvMeus_(p)).filter(function (x) { return x.id === String(b.id); })[0]; if (!d || d.status === 'EXCLUIDO') return { ok: false, erro: 'Não achei esse fechamento.' };
    var id = d.id, t = String(b.texto || '').trim().slice(0, 1000), em = agora_(); delete d.id; d.conversa = d.conversa || [];
    if (b.lida) { var k = ger ? 'conv_op' : 'conv_ger'; if (!d[k]) return { ok: true, conversa: d.conversa }; delete d[k]; }
    else { if (!t) return { ok: false, erro: 'Escreva a mensagem.' }; if (d.conversa.length >= 80) return { ok: false, erro: 'Essa conversa ficou grande demais. Fale direto com a pessoa.' };
      d.conversa.push({ em: em.slice(0, 19), de: ger ? 'ger' : 'op', por: String(p.nome || '').split(' ').slice(0, 2).join(' '), txt: t }); d[ger ? 'conv_ger' : 'conv_op'] = em.slice(0, 19); delete d[ger ? 'conv_op' : 'conv_ger']; }
    var g = salvar_([{ col: 'pdv', id: id, data: d }], quem, true, false); return g.ok ? { ok: true, conversa: d.conversa } : g;
  } finally { lk.releaseLock(); }
}
function pdvAjuste_(b, p, quem) {
  var a = b.ajuste || {}, d = pdvMeus_(p).filter(function (x) { return x.id === String(b.id); })[0]; if (!d || !d.enviado_em || d.status === 'EXCLUIDO') return { ok: false, erro: 'Não achei esse fechamento.' };
  if (agora_().slice(0, 19) > pdvAjAte_(d)) return { ok: false, erro: 'O prazo para acrescentar ajuste terminou às ' + PDV_AJ_HORA + '. Fale com o gerente.' };
  var arq = function (f) { return f && f.asset ? { asset: String(f.asset), mime: String(f.mime || ''), nome: String(f.nome || '').slice(0, 80), seg: Number(f.seg) || undefined } : null; }, num = function (x) { return typeof x === 'number' && isFinite(x) ? x : null; };
  var n = { id: 'd' + Utilities.getUuid().slice(0, 8), tipo: String(a.tipo || 'OUTRO').slice(0, 20), texto: String(a.texto || '').slice(0, 1500), de: num(a.de), para: num(a.para), valor: num(a.valor), venda: String(a.venda || '').slice(0, 20), forma_de: String(a.forma_de || '').slice(0, 40), forma_para: String(a.forma_para || '').slice(0, 40), audio: arq(a.audio), fotos: (a.fotos || []).slice(0, 10).map(arq).filter(Boolean), depois: agora_(), transcrito: !!a.transcrito };
  if (!n.texto && !n.audio && !n.fotos.length && n.de == null && !n.valor) return { ok: false, erro: 'Escreva, grave ou anexe o ajuste.' };
  var id = d.id; delete d.id; d.ajustes = (d.ajustes || []).concat([n]); if (d.ajustes.length > 40) return { ok: false, erro: 'Muitos ajustes nesse turno. Fale com o gerente.' };
  var g = salvar_([{ col: 'pdv', id: id, data: d }], quem, false, false); if (!g.ok) return g; log_(quem, 'pdvAjuste', id); return { ok: true };
}
/** Operadores (caixas e líderes do posto) para reconhecer o dono do fechamento pelo nome da fita. */
function pdvOperadores_(c) {
  var l = [], cf = luCfgs_(), g = Array.isArray(c.grupos) ? c.grupos : ['caixa', 'lider'], ex = (c.codigos || []).map(function (x) { return String(x).toLowerCase(); }), po = String(c.posto || '16');
  ((cf[po] || {}).colaboradores || []).forEach(function (k) { if (!k.ativo || !k.cod || !k.nome) return; if (g.indexOf(grupoDe_({ perfis: luPerfis_('', k.funcao) })) >= 0 || ex.indexOf(k.cod.toLowerCase()) >= 0) l.push({ codigo: k.cod, nome: k.nome }); }); return l;
}
function pdvDono_(nome, ops) {
  var n = nomeN_(nome).split(' ').filter(function (x) { return x.length > 2; }); if (n.length < 2) return null;
  var ig = ops.filter(function (o) { return nomeN_(o.nome) === nomeN_(nome); }); if (ig.length === 1) return ig[0];
  var l = ops.filter(function (o) { var q = nomeN_(o.nome).split(' ').filter(function (x) { return x.length > 2; }); if (q.length < 2 || q[0] !== n[0]) return false; var a = q.length < n.length ? q : n, b = q.length < n.length ? n : q; return a.every(function (x) { return b.indexOf(x) >= 0; }); });
  return l.length === 1 ? l[0] : null;
}
/** Fechamento (PDF, foto, ZIP ou RAR já aberto) subido no computador do caixa: reconhece o dono e deixa disponível só para ele. Quem sobe não recebe os valores. */
function pdvSubir_(b, p, quem, c) {
  var d = b.doc || {}, arqs = (d.arquivos || []).filter(function (f) { return f && f.asset; }).slice(0, 12).map(function (f) { return { asset: String(f.asset), mime: String(f.mime || ''), nome: String(f.nome || '').slice(0, 80), h: String(f.h || '').slice(0, 16) }; });
  if (!arqs.length) return { ok: false, erro: 'Nenhum arquivo.' };
  var ruim = pdvConfere_(d, false); if (ruim) return { ok: false, erro: 'TURNO', msg: ruim };
  var ops = pdvOperadores_(c), dono = b.dono ? ops.filter(function (o) { return String(o.codigo) === String(b.dono); })[0] : pdvDono_(d.nomeFita, ops);
  var ant = pdvLer_('pdv').filter(function (x) { return x.id && x.status !== 'EXCLUIDO' && x.data === d.data && Number(x.cod) === Number(d.cod); })[0];
  if (ant) dono = ant.operador;   // o turno já tem dono
  if (ant && dono) { var ja = (ant.arquivos || []).map(function (f) { return f.h; }).filter(Boolean); arqs = arqs.filter(function (f) { return !f.h || ja.indexOf(f.h) < 0; }); if (!arqs.length) return { ok: true, dono: String(dono.nome).split(' ').slice(0, 2).join(' '), cod: d.cod, data: d.data, repetido: true }; }   // o mesmo arquivo de novo não duplica
  if (!dono) return { ok: false, erro: 'QUEM', msg: 'Não reconheci de quem é esse fechamento. Escolha o operador.', lista: ops };
  var curto = String(dono.nome).split(' ').slice(0, 2).join(' '), em = agora_(), x;
  if (ant && ant.status !== 'RECEBIDO') { x = JSON.parse(JSON.stringify(ant)); delete x.id; x.arquivos = (x.arquivos || []).concat(arqs).slice(-20); x.recebido_em = x.recebido_em || em;
    var g0 = salvar_([{ col: 'pdv', id: ant.id, data: x }], quem, false, false); if (!g0.ok) return g0; log_(quem, 'pdvSubir', 'arquivo juntado ao turno ' + d.cod); return { ok: true, dono: curto, cod: d.cod, data: d.data, junto: true }; }
  var id = ant ? ant.id : d.data + '-' + d.cod + '-' + Utilities.getUuid().slice(0, 6), num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, val = {}; PDV_NUM.forEach(function (k) { val[k] = num((d.val || {})[k]); });
  x = { data: d.data, cod: Number(d.cod), caixa: num(d.caixa), turno: num(d.turno), abertura: String(d.abertura || '').slice(0, 8), fechamento: String(d.fechamento || '').slice(0, 8), nomeFita: String(d.nomeFita || '').slice(0, 80), val: val, lido: val, duvida: (d.duvida || []).slice(0, 10), sangrias: (d.sangrias || []).slice(0, 80), opnf: (d.opnf || []).slice(0, 20), formas: (d.formas || []).slice(0, 80).map(function (f) { return { cod: num(f.cod), nome: String(f.nome || '').slice(0, 40), qtd: num(f.qtd), total: num(f.total) || 0, lido: num(f.total) || 0, ok: !!f.ok, nova: !!f.nova, origem: 'arquivo', itens: [], papel: false }; }),
    despesas: [], cheques: [], ajustes: [], fotos: [], obs: '', arquivos: (ant && ant.arquivos || []).concat(arqs).slice(-20), operador: { codigo: String(dono.codigo), nome: dono.nome }, status: 'RECEBIDO', recebido_em: em, recebido_por: quem, recebido_de: String(b.de || 'link').slice(0, 10) };
  if (ant && ant.rasc) { x.rasc = ant.rasc; x.rasc_em = ant.rasc_em; }   // não perde o que já foi conferido
  var completo = PDV_NUM.every(function (k) { return PDV_OPC[k] || val[k] != null; }), mvs = pdvMov_(x, id, dono.nome, ant), g; if (!completo && !x.so_registro) delete x.mov_id; g = salvar_((completo || x.so_registro ? mvs : []).concat([{ col: 'pdv', id: id, data: x }]), quem, false, false); if (!g.ok) return g;
  log_(quem, 'pdvSubir', d.data + ' turno ' + d.cod + ' para ' + dono.codigo); return { ok: true, item: String(dono.codigo) === String(p.codigo) ? pdvVisao_(Object.assign(JSON.parse(JSON.stringify(x)), { id: id })) : undefined, dono: curto, cod: d.cod, data: d.data, completo: completo };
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
const LU_VERSAO = '1.1.0';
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
  const c = CacheService.getScriptCache(), em = c.get('lu_cfgs2');
  if (em) { try { return JSON.parse(em); } catch (e) { } }
  const t = luLinhasParciais_('Config'), o = {};
  t.rows.forEach(function (r) { try { const j = JSON.parse(r[1]); o[String(r[0])] = { nome: j.nome || '', colaboradores: (j.colaboradores || []).map(function (k) { return { cod: String(k.cod || '').trim(), nome: k.nome || '', funcao: k.funcao || '', lider: k.lider || '', ativo: k.ativo !== false }; }), emailCodigos: j.emailCodigos || {}, central: !(j.rec && j.rec.central === false), vence: j.rec && j.rec.sesOn === false ? 0 : Math.min(365, Math.max(1, Number(j.rec && j.rec.sesDias) || 30)), acesso: j.acessoApps || {}, gerenteEmail: (j.destinos && j.destinos.gerente && j.destinos.gerente.email) || '' }; } catch (e) { } });
  try { const s = JSON.stringify(o); if (s.length < 90000) c.put('lu_cfgs2', s, 300); } catch (e) { }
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
/* Login único 1.1.0 (28/12/2026) – CENTRAL DE USUÁRIOS (Parciais › Ajustes). Cada pessoa segue a função dela; o gerente pode liberar, mudar o nível ou bloquear app por app.
 * Fica no cadastro do posto: cfg.acessoApps = { codigo: { comanda:'CAIXA', troca:'' (bloqueado) … } }. Sem a chave = padrão da função. cfg.rec.central = false desliga.
 * Gerente e administrador não entram na regra. GERENTE e ADMIN nunca são dados por aqui (vêm do cadastro). p.base = perfil da função, antes da regra. */
const LU_NIVEIS = { comanda: ['FRENTISTA', 'CAIXA', 'LIDER'], troca: ['TROCADOR', 'CAIXA', 'IMPORTACAO'], encerrante: ['lider'], recolha: ['sim'], relatorios: ['sim'], pdv: ['sim'] };
function luAcesso_(p, cfg) {
  p.base = p.perfis.comanda; p.baseT = p.perfis.troca;
  if (!cfg || !cfg.central || p.admin || p.papel === 'gerente' || p.perfis.comanda === 'GERENTE') return p;
  const a = (cfg.acesso || {})[String(p.codigo).toLowerCase()]; if (!a) return p;
  const n = {}; Object.keys(LU_NIVEIS).forEach(function (k) { if (typeof a[k] === 'string' && (a[k] === '' || LU_NIVEIS[k].indexOf(a[k]) >= 0)) { p.perfis[k] = a[k]; n[k] = a[k]; } });
  if (Object.keys(n).length) p.apps = n;
  return p;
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
  return luAcesso_(p, cfgs[p.posto]);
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
/** 01/01/2027: a sessão vence sem uso (Parciais › Ajustes › Recursos: sesOn e sesDias, padrão 30 dias). Renova a cada dia de uso.
 *  Sessões antigas contam a partir de LU_VENCE_INI. Se não der para ler a configuração, não derruba ninguém. */
const LU_VENCE_INI = '2027-01-01';
function luVenceu_(uso, p, hoje) {
  try {
    const C = luCfgs_(), c = C[String(p.posto || '')] || C[Object.keys(C)[0]] || {}, v = c.vence === undefined ? 30 : Number(c.vence); if (!v) return false;
    let u = uso && uso.getTime ? Utilities.formatDate(uso, 'America/Recife', 'yyyy-MM-dd') : String(uso || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(u) || u < LU_VENCE_INI) u = LU_VENCE_INI;
    return (Date.parse(hoje + 'T00:00:00Z') - Date.parse(u + 'T00:00:00Z')) / 864e5 > v;
  } catch (e) { return false; }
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
  if (luVenceu_(row[4], p, ag.slice(0, 10))) return null;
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
  CacheService.getScriptCache().remove('lu_cfgs2');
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

/* >>> METAS_ (gerado de parciais-venda/index.html por metas.py: não editar à mão) */
var METAS_ = (function () {
var S = {};
const hmin=h=>{const [a,b]=String(h).split(':').map(Number);return (a||0)*60+(b||0)};
const pad=n=>String(n).padStart(2,'0');
const isoLocal=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDias=(iso,n)=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return isoLocal(d)};
const diaSemana=iso=>new Date(iso+'T12:00:00').getDay();
const FUNC_PADRAO=[{nome:'Frentista',vende:true},{nome:'Trocador de óleo',vende:true},{nome:'Caixa',vende:true},{nome:'Líder',vende:true},{nome:'Triagem',vende:false},{nome:'Vigilante',vende:false},{nome:'ASG',vende:false},{nome:'Jovem aprendiz ADM',vende:false},{nome:'Jovem aprendiz Frentista',vende:false},{nome:'Outro',vende:true}];
const CICLO={'12x36':[2,1],'6x1':[7,6],'6x2':[8,6]};
const MIX_COL=['lub','adt','car','arla','pec'];
const memo=new WeakMap();
const cfgDe=p=>S.cfgs[p];
function calc(cfg,itens){ if(memo.has(itens)&&memo.get(itens).cfg===cfg) return memo.get(itens).r;
  const v={},q={};cfg.categorias.forEach(c=>{v[c.id]=0}); const pm={},sm={}; const sem={};
  cfg.categorias.forEach(c=>{(c.produtos||[]).forEach(x=>{pm[x]=pm[x]||c});(c.setores||[]).forEach(x=>{sm[x]=sm[x]||c})});
  for(const it of itens||[]){ const c=pm[it.c]||sm[it.s]; if(c) v[c.id]+= c.un==='L'?it.q:it.v; else { sem[it.s]=(sem[it.s]||0)+it.v; } }
  const r={v,sem}; memo.set(itens,{cfg,r}); return r }
const grupo=(cfg,g)=>cfg.categorias.filter(c=>c.grupo===g);
const somaG=(cfg,v,g)=>grupo(cfg,g).reduce((a,c)=>a+(v[c.id]||0),0);
const metaG=(cfg,g,f=()=>1)=>grupo(cfg,g).reduce((a,c)=>a+c.meta*f(c),0);
const zeros=cfg=>Object.fromEntries(cfg.categorias.map(c=>[c.id,0]));
function fimFech(cfg,t){const F=cfg.fechamentos.map(hmin);return t===F.length-1?1440:F[t]}
function parciaisOrd(d){return Object.values(d?.parciais||{}).sort((a,b)=>a.h<b.h?-1:1)}
function ultimo(d){const a=parciaisOrd(d);return a[a.length-1]||null}
function porVend(cfg,itens){ const g={}; for(const it of itens||[]) (g[it.vd]=g[it.vd]||[]).push(it); const o={}; for(const k in g) o[k]=calc(cfg,g[k]).v; return o }
const semAc=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
function funcoesCfg(cfg){ const L=FUNC_PADRAO.map(f=>({...f,padrao:true})); for(const f of (cfg?.funcoes||[])){ if(!f||!f.nome) continue; const x=L.find(y=>semAc(y.nome)===semAc(f.nome)); if(x){ x.vende=f.vende!==false; if(f.oculta) x.oculta=true } else L.push({nome:f.nome,vende:f.vende!==false}) } return L }
function vendeK(cfg,k){ if(!k||!k.funcao) return true; const f=funcoesCfg(cfg).find(x=>semAc(x.nome)===semAc(k.funcao)); return f?f.vende!==false:true }
const colab=(cfg,vd)=>(cfg.colaboradores||[]).find(x=>String(x.cod)===String(vd));
const nomeVend=(cfg,vd,dv)=>colab(cfg,vd)?.nome||dv?.nomes?.[vd]||('Vendedor '+vd);
const fimMes=t=>{const d=new Date(+t.slice(0,4),+t.slice(5,7),0);return isoLocal(d)};
const _cm=new Map();
function cfgMes(cfg,data){ if(!cfg||!data) return cfg; const mm=cfg.metasMes?.[data.slice(0,7)]?.cat; if(!mm) return cfg; let mp=_cm.get(cfg); if(!mp){mp={};_cm.set(cfg,mp)}
  const key=data.slice(0,7); if(!mp[key]) mp[key]=Object.assign({},cfg,{categorias:cfg.categorias.map(x=>mm[x.id]!=null&&mm[x.id]!==''?Object.assign({},x,{meta:+mm[x.id]}):x)}); return mp[key] }
function escList(k){ return k?.escalas?.length?k.escalas:[{desde:'',tipo:k?.escala||'diario',base:''}] }
function escalaDe(k,d){ const L=escList(k).filter(e=>!e.desde||e.desde<=d).sort((a,b)=>(a.desde||'')<(b.desde||'')?-1:1); if(L.length) return L[L.length-1];
  const P=escList(k).filter(e=>e.desde&&e.desde.slice(0,7)===String(d).slice(0,7)).sort((a,b)=>a.desde<b.desde?-1:1)[0]; return P||{tipo:'diario'} }
const trabalha=(k,d)=>{ const e=escalaDe(k,d), t=e.tipo||'diario'; if(t==='diario') return true; const dia=+d.slice(8); if(t==='lista') return !(e.folgas||[]).includes(dia); if(t==='par') return dia%2===0; if(t==='impar') return dia%2===1; if(t==='5x2'){ const ds=diaSemana(d); return ds>=1&&ds<=5 }
  const c=CICLO[t]; if(!c||!e.base) return true; const n=Math.round((new Date(d+'T12:00:00')-new Date(e.base+'T12:00:00'))/864e5); return ((n%c[0])+c[0])%c[0]<c[1] };
const diasMes=(k,mes)=>{let n=0;for(let d=mes+'-01';d<=fimMes(mes+'-01');d=addDias(d,1)) if(trabalha(k,d)) n++;return n};
function diasTrab(cfg,vd,mes,k){ const x=cfg.metasMes?.[mes]?.col?.[vd]; return x?.dias?+x.dias:diasMes(k||{},mes) }
function metaCol(cfg,vd,mes,key,k){ if(!vendeK(cfg,k||colab(cfg,vd))) return 0; const x=cfg.metasMes?.[mes]?.col?.[vd]; const dt=diasTrab(cfg,vd,mes,k);
  if(key==='comb') return x&&x.c!=null&&x.c!==''?+x.c:(k?.metaComb?k.metaComb*dt:0);
  if(key==='mix'){ if(x){ const s=['lub','adt','car','arla','pec'].reduce((a,q)=>a+(+x[q]||0),0); if(s) return s; if(x.m) return +x.m } return k?.metaMix?k.metaMix*dt:0 }
  return x&&x[key]!=null?+x[key]||0:0 }
function metaDiaColab(cfg,k,d){ if(!vendeK(cfg,k)) return null; const mes=d.slice(0,7), cm=cfgMes(cfg,d), dt=diasTrab(cfg,String(k.cod),mes,k)||0; if(!dt) return null;
  const o={}, comb=metaCol(cfg,String(k.cod),mes,'comb',k)/dt, gc=grupo(cm,'comb'), tc=gc.reduce((a,c)=>a+(+c.meta||0),0); let tem=comb>0;
  cm.categorias.forEach(c=>{ if(c.grupo==='comb') o[c.id]=tc?comb*(+c.meta||0)/tc:comb/(gc.length||1); else { const v=MIX_COL.includes(c.id)?metaCol(cfg,String(k.cod),mes,c.id,k)/dt:0; o[c.id]=v; if(v>0) tem=true } });
  if(!tem&&k.metaMix){ const gm=grupo(cm,'mix'), tm=gm.reduce((a,c)=>a+(+c.meta||0),0); gm.forEach(c=>o[c.id]=tm?k.metaMix*(+c.meta||0)/tm:0); tem=true }
  return tem?o:null }
function metaColPer(cfg,k,de,ate){ const o=zeros(cfg); if(!k) return o; for(let d=de;d<=ate;d=addDias(d,1)){ if(!trabalha(k,d)) continue; const md=metaDiaColab(cfg,k,d); if(md) cfg.categorias.forEach(c=>o[c.id]+=md[c.id]||0) } return o }
const porHorario=cfg=>!!(cfg&&cfg.vendaPorHorario&&(cfg.lideres||[]).some(l=>l.ativo!==false&&l.ini&&l.fim));
const noturno=k=>!!(k&&k.ini&&k.fim&&hmin(k.ini)>hmin(k.fim));
function madrugada(cfg,d,vd,k){ const dv=S.vend[cfg.codigo+'_'+d]; if(!dv) return null; const cm=cfgMes(cfg,d), lim=hmin(k.fim)+30; let ok=null;
  for(const p of parciaisOrd(dv)){ const fim=p.tipo==='fech'&&p.turno!=null?fimFech(cm,p.turno):hmin(p.h); if(fim<=lim) ok=p }
  return ok?(porVend(cm,ok.itens)[vd]||null):null }
function colabAgg(cfg,de,ate){ const o={}, ph=porHorario(cfg), vist={};
  const add=(vd,dv,d,v,conta)=>{ if(d<de||d>ate) return; if(!conta&&!cfg.categorias.some(c=>Math.abs(v?.[c.id]||0)>0.001)) return; const a=o[vd]=o[vd]||{nome:nomeVend(cfg,vd,dv),v:zeros(cfg),dias:0}; const ch=vd+'|'+d; if(conta&&!vist[ch]){ vist[ch]=1; a.dias++ } cfg.categorias.forEach(c=>a.v[c.id]+=v?.[c.id]||0) };
  for(let d=de;d<=(ph?addDias(ate,1):ate);d=addDias(d,1)){ const dv=S.vend[cfg.codigo+'_'+d], u=ultimo(dv); if(!u) continue; const pv=porVend(cfg,u.itens);
    for(const vd in pv){ const k=colab(cfg,vd);
      if(ph&&noturno(k)){ const m=madrugada(cfg,d,vd,k), r={}, s=v=>cfg.categorias.reduce((x,c)=>x+Math.abs(v?.[c.id]||0),0); cfg.categorias.forEach(c=>r[c.id]=(pv[vd][c.id]||0)-(m?.[c.id]||0));
        if(m) add(vd,dv,addDias(d,-1),m,s(m)>0.5); add(vd,dv,d,r,s(r)>0.5) }
      else add(vd,dv,d,pv[vd],true) } } return o }
function somaPeriodoVend(cfg,de,ate){ const t=zeros(cfg); for(let d=de;d<=ate;d=addDias(d,1)){ const u=ultimo(S.dias[cfg.codigo+'_'+d])||ultimo(S.vend[cfg.codigo+'_'+d]); if(!u) continue; const v=calc(cfgMes(cfg,d),u.itens).v; cfg.categorias.forEach(c=>t[c.id]+=v[c.id]||0) } return t }
/* meta de quem já bateu o mês: cópia de parciais-venda/metasup.js (marcas = linha do dia 1º na aba Marcas do Parciais) */
function supDe(cfg,k,d){ const rc=cfg.rec||{}, out={}; if(!k||rc.metaSup===false||!vendeK(cfg,k)) return out; const m0=d.slice(0,8)+'01', vd=String(k.cod);
  S.sup=S.sup||{}; if(!S.sup[d]){ const o={}; for(let x=m0;x<d;x=addDias(x,1)){ const a=colabAgg(cfg,x,x); for(const v in a) (o[v]=o[v]||[]).push({d:x,v:a[v].v}) } S.sup[d]=o }
  const D=S.sup[d][vd]||[]; if(!D.length) return out; const M=metaColPer(cfg,k,m0,fimMes(d)), lid=(S.marcas||{})['md_'+vd]||{}, modo=rc.metaSupModo||'tres'; let n=0; for(let x=m0;x<=fimMes(d);x=addDias(x,1)) if(trabalha(k,x)) n++;
  ['comb','lub','adt','car','pec','arla'].forEach(id=>{ const val=o=>id==='comb'?somaG(cfg,o,'comb'):(+(o||{})[id]||0), mes=val(M), feito=D.reduce((a,x)=>a+val(x.v),0); if(!(mes>0&&feito>=mes)) return;
    const V=D.map(x=>({d:x.d,v:val(x.v)})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v), med=L=>L.length?L.reduce((a,x)=>a+x.v,0)/L.length:0; let auto=0;
    if(modo==='melhor') auto=V.length?V[0].v:0; else if(modo==='semana'){ const G={}; V.forEach(x=>(G[diaSemana(x.d)]=G[diaSemana(x.d)]||[]).push(x)); auto=Math.max(0,...Object.values(G).map(med)) } else auto=med(V.slice(0,3));
    const l=+lid[id]||0; out[id]=l>0?l:Math.max(auto,mes/Math.max(1,n)) }); return out }
function metaDiaSupP(cfg,k,d,s){ const b=metaColPer(cfg,k,d,d), t=somaG(cfg,b,'comb'); if(!trabalha(k,d)||!cfg.categorias.some(c=>b[c.id]>0)) return b; if(s.comb&&t>0) grupo(cfg,'comb').forEach(c=>b[c.id]=b[c.id]*s.comb/t); for(const id in s) if(id!=='comb'&&b[id]!=null) b[id]=s[id]; return b }
/* daqui para baixo é só do Fechamento */
function pes(cfg,v,m){ var g=function(q){ return {v:somaG(cfg,v||{},q),m:somaG(cfg,m||{},q)}; };
  return {comb:g('comb'),mix:g('mix'),itens:cfg.categorias.map(function(c){ return {id:c.id,nome:c.nome,un:c.un,g:c.grupo,v:(v||{})[c.id]||0,m:(m||{})[c.id]||0}; }).filter(function(x){ return x.v>0.004||x.m>0; })}; }
function pos(cfg,ag,vd,q){ var l=Object.keys(ag).map(function(k){ return {k:k,x:somaG(cfg,ag[k].v,q)}; }).filter(function(x){ return x.x>0.004; }).sort(function(a,b){ return b.x-a.x; }); for(var i=0;i<l.length;i++) if(l[i].k===vd) return {p:i+1,de:l.length}; return null; }
/** Tudo de cada colaborador do posto: meta e venda do dia e do mês, parciais do dia e posição (sem nome de ninguém). */
function tudo(cfg,vend,dias,t,agoraMin,marcas){ S={vend:vend,dias:dias,cfgs:{},curvas:{},marcas:marcas||{}}; S.cfgs[cfg.codigo]=cfg; var m0=t.slice(0,8)+'01', fm=fimMes(m0), o={}, agM=colabAgg(cfg,m0,t), agD={}, cm=cfgMes(cfg,t);
  (cfg.colaboradores||[]).forEach(function(k){ if(!k||!k.cod||k.ativo===false) return; var vd=String(k.cod), not=porHorario(cfg)&&noturno(k), d=not&&agoraMin<hmin(k.fim)+60?addDias(t,-1):t;
    var aD=agD[d]=agD[d]||colabAgg(cfg,d,d), P=[], somas=function(v){ return {comb:somaG(cfg,v||{},'comb'),mix:somaG(cfg,v||{},'mix')}; };
    var dv=vend[cfg.codigo+'_'+d], base=not?somas(madrugada(cfg,d,vd,k)):{comb:0,mix:0}, fim0={comb:0,mix:0};
    parciaisOrd(dv).forEach(function(p){ var x=somas(porVend(cfg,p.itens)[vd]), y={h:p.h,comb:x.comb-base.comb,mix:x.mix-base.mix}; fim0=y; if(!not||hmin(p.h)>hmin(k.ini)) P.push(y); });
    if(not) parciaisOrd(vend[cfg.codigo+'_'+addDias(d,1)]).forEach(function(p){ if(hmin(p.h)<=hmin(k.fim)+30){ var x=somas(porVend(cfg,p.itens)[vd]); P.push({h:p.h,comb:fim0.comb+x.comb,mix:fim0.mix+x.mix}); } });
    var sp=supDe(cfg,k,d); o[vd]={dia:Object.assign({data:d,trab:trabalha(k,d),sup:trabalha(k,d)?Object.keys(sp):[]},pes(cm,(aD[vd]||{}).v,metaDiaSupP(cfg,k,d,sp))),mes:Object.assign({ate:t},pes(cm,(agM[vd]||{}).v,metaColPer(cfg,k,m0,fm))),parciais:P.filter(function(x){ return x.comb>0.004||x.mix>0.004; }),rank:{dia:{comb:pos(cfg,aD,vd,'comb'),mix:pos(cfg,aD,vd,'mix')},mes:{comb:pos(cfg,agM,vd,'comb'),mix:pos(cfg,agM,vd,'mix')}},vende:vendeK(cfg,k)}; });
  var u=ultimo(dias[cfg.codigo+'_'+t]), vM=somaPeriodoVend(cfg,m0,t), vD=u?calc(cm,u.itens).v:null, dm=+fm.slice(8), g=function(v,q,n){ return {v:somaG(cfg,v,q),m:metaG(cm,q)*n}; };
  return {p:o,posto:{nome:cfg.nome||'',h:u?u.h:'',dia:vD?{comb:g(vD,'comb',1),mix:g(vD,'mix',1)}:null,mes:{comb:g(vM,'comb',dm),mix:g(vM,'mix',dm)}}}; }
return {tudo:tudo};
})();
/* <<< METAS_ */
