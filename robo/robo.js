// Robô do Forms – Fechamento de Caixa (Postos Pichilau) – roda no DP002 (C:\RoboFechamento)
// Pergunta ao servidor do app a cada 30 s se há "Enviar Forms" pedido; abre o Forms no Chrome dele
// (perfil próprio, logado como apoio.escada pelo LOGIN-FORMS.bat), responde pelas perguntas, anexa as fichas e envia.
// Pedido de teste: preenche tudo e NÃO envia (devolve o print para conferir).
'use strict';
const VERSAO = '1.0.3';
const fs = require('fs'), path = require('path'), os = require('os');
const BASE = __dirname, DADOS = path.join(BASE, 'dados');
fs.mkdirSync(DADOS, { recursive: true });
const CFG = (() => { try { return JSON.parse(fs.readFileSync(path.join(BASE, 'config.json'), 'utf8')); } catch (e) { return {}; } })();
const FORMS = CFG.formsUrl || 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=u60XR3CSsk6wVXnZ-J-PJdWkeQH7Ep9LhlZn5aocqiJUNDY2MkJJU1JHVkZNNlYxS0I5Nk44RVpCRy4u';
const INTERVALO = (CFG.intervaloSeg || 30) * 1000;
const PERFIL = path.join(BASE, 'perfil-forms');

function log(...a) {
  const l = new Date().toLocaleString('pt-BR') + ' ' + a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ');
  console.log(l); try { fs.appendFileSync(path.join(DADOS, 'robo.log'), l + '\n'); } catch (_) {}
}
async function api(acao, dados) {
  const r = await fetch(CFG.servidorUrl, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ robo: 1, acao, chave: CFG.chave, versao: VERSAO, pc: os.hostname() }, dados || {})) });
  const j = await r.json(); if (!j || j.ok === false) { const e = new Error((j && (j.msg || j.erro)) || 'erro no servidor'); e.codigo = j && j.erro; throw e; } return j;
}
function chrome() {
  if (CFG.chrome && fs.existsSync(CFG.chrome)) return CFG.chrome;
  const L = [process.env.PROGRAMFILES + '\\Google\\Chrome\\Application\\chrome.exe', process.env['PROGRAMFILES(X86)'] + '\\Google\\Chrome\\Application\\chrome.exe',
    (process.env.LOCALAPPDATA || '') + '\\Google\\Chrome\\Application\\chrome.exe', process.env['PROGRAMFILES(X86)'] + '\\Microsoft\\Edge\\Application\\msedge.exe', process.env.PROGRAMFILES + '\\Microsoft\\Edge\\Application\\msedge.exe'];
  const f = L.find(x => x && fs.existsSync(x)); if (!f) throw new Error('Google Chrome (ou Edge) não encontrado neste computador.'); return f;
}
async function abrir(visivel) {
  const { chromium } = require('playwright-core');
  return chromium.launchPersistentContext(PERFIL, { executablePath: chrome(), headless: !visivel, viewport: { width: 1280, height: 900 }, locale: 'pt-BR',
    args: ['--disable-blink-features=AutomationControlled', '--no-first-run', '--no-default-browser-check'] });
}
const esperar = ms => new Promise(r => setTimeout(r, ms));
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---------- regras: pergunta (pelo texto) → resposta ---------- */
function regra(t, R) {
  const L = [
    [/qual [ée] a sua unidade/i, 'radio', R.unidade || 'Escada BR'],
    [/corre[çc][ãa]o de algum saldo/i, 'radio', 'Não'],
    [/mais de um dia/i, 'radio', R.maisDeUmDia],
    [/movimento de quais dias|movimento de qual dia/i, 'texto', R.dias],
    [/saldo de numer[áa]rio em ESP[ÉE]CIE/i, 'texto', R.especie],
    [/saldo de numer[áa]rio em MOEDAS/i, 'texto', R.moeda],
    [/suprimento inicial do dia/i, 'texto', R.suprimento],
    [/houve dep[óo]sito/i, 'radio', R.houveDeposito],
    [/informe o valor depositado/i, 'texto', R.deposito],
    [/saldo total do NUMER[ÁA]RIO/i, 'texto', R.total],
    [/anexe aqui os cheques [ÀA] VISTA/i, 'arquivo', 'vista'],
    [/anexe aqui os cheques PR[ÓO]XIMO/i, 'arquivo', 'prazo'],
    [/cheque [ÀA] VISTA/i, 'radio', R.chequeVista],
    [/cheque PR[ÓO]XIMO/i, 'radio', R.chequePrazo],
    [/comprova\w* de cada uma das vendas/i, 'arquivo', 'tela'],
    [/c[óo]digo de todas as vendas/i, 'texto', R.vendasTela],
    [/forma de pagamento/i, 'texto', R.formasTela],
    [/voltou para tela/i, 'radio', R.voltouTela],
    [/FECHAMENTO DE TURNO|fichas de fechamento/i, 'arquivo', 'fechamento'],
    [/algum ajuste a ser feito/i, 'texto', R.ajustes]];
  const x = L.find(([re]) => re.test(t)); return x ? { tipo: x[1], valor: x[2] } : null;
}
async function marcarRadio(q, valor) {
  if (!valor) throw new Error('sem resposta');
  const r = q.getByRole('radio', { name: valor, exact: true });
  if (await r.count()) { await r.first().check({ force: true }); return; }
  const it = q.locator('[data-automation-id="choiceItem"]').filter({ hasText: new RegExp('^\\s*' + escRe(valor) + '\\s*$', 'i') });
  if (await it.count()) { await it.first().click(); return; }
  throw new Error('não achei a opção "' + valor + '"');
}
async function preencher(q, valor) {
  const inp = q.locator('input[type="text"], textarea, input:not([type]), input[type="number"]').first();
  const tentativas = [String(valor == null ? '' : valor)];
  if (/^-?[\d.]+,\d{2}$/.test(tentativas[0])) tentativas.push(tentativas[0].replace(/\./g, ''), tentativas[0].replace(/\./g, '').replace(',', '.'));
  for (const v of tentativas) {
    await inp.click(); await inp.fill(''); await inp.fill(v); await inp.press('Tab'); await esperar(400);
    const erro = await q.locator('[role="alert"], [data-automation-id="validationError"]').count();
    if (!erro) return v;
  }
  throw new Error('o Forms recusou o valor "' + valor + '"');
}
async function anexar(page, q, arquivos) {
  if (!arquivos || !arquivos.length) throw new Error('falta o arquivo para esta pergunta');
  const quer = arquivos.map(f => path.basename(f));
  const delSel = 'button[aria-label*="Excluir"], button[aria-label*="Remover"], button[aria-label*="Delete"], button[aria-label*="Remove"]';
  const anexados = async () => (await q.locator(delSel).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || '')))
    .map(t => t.replace(/^(Excluir|Remover|Delete|Remove)\s*/i, '').replace(/^["“]|["”]$/g, '').trim());
  // 1.0.1: o Forms guarda o rascunho. Se já estão exatamente os mesmos arquivos, deixa como está.
  let ja = await anexados();
  if (ja.length && ja.length === quer.length && quer.every(n => ja.includes(n))) return;
  for (let i = 0; i < 10 && ja.length; i++) {   // rascunho antigo com outros arquivos: tira (o botão só aparece com o mouse em cima)
    const b = q.locator(delSel).first();
    try { await b.hover({ force: true, timeout: 3000 }); } catch (_) {}
    try { await b.click({ force: true, timeout: 5000 }); } catch (_) { await b.evaluate(el => el.click()).catch(() => {}); }
    await esperar(900);
    const conf = page.getByRole('button', { name: /^(excluir|remover|sim|ok|delete|remove)$/i });   // confirmação, se o Forms perguntar
    if (await conf.count().catch(() => 0)) { try { await conf.last().click({ timeout: 3000 }); await esperar(600); } catch (_) {} }
    const agora = await anexados(); if (agora.length >= ja.length) throw new Error('não consegui tirar o anexo antigo do rascunho (' + ja.join(', ') + ')'); ja = agora;
  }
  const fi = q.locator('input[type="file"]');
  if (await fi.count()) await fi.first().setInputFiles(arquivos);
  else {
    const [ch] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), q.getByRole('button', { name: /carregar|upload|arquivo/i }).first().click()]);
    await ch.setFiles(arquivos);
  }
  const nomes = arquivos.map(f => path.basename(f).replace(/\.[^.]+$/, '').slice(0, 25));
  for (let s = 0; s < 120; s++) {
    const txt = (await q.innerText()).replace(/\s+/g, ' ');
    if (nomes.every(n => txt.includes(n))) return;
    await esperar(1000);
  }
  throw new Error('o anexo não terminou de carregar em 2 minutos');
}

/* 1.0.1: atualização sozinho (pega o robo.js do GitHub do app; o INICIAR.bat reinicia em 10 s) */
const ATUALIZA_URL = CFG.atualizaUrl || 'https://raw.githubusercontent.com/apoio-escada/fechamento-caixa/main/robo/robo.js';
const verNum = v => String(v || '0').split('.').map(n => parseInt(n, 10) || 0).reduce((a, n) => a * 1000 + n, 0);
async function atualizar() {
  try {
    const r = await fetch(ATUALIZA_URL + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const txt = await r.text(); const m = /const VERSAO = '([\d.]+)'/.exec(txt);
    if (!m || verNum(m[1]) <= verNum(VERSAO) || !/Robô do Forms/.test(txt)) return;
    new (require('vm').Script)(txt, { filename: 'robo-novo.js' });   // confere que o arquivo novo está inteiro
    const alvo = path.join(BASE, 'robo.js');
    fs.copyFileSync(alvo, path.join(DADOS, 'robo-' + VERSAO + '.js.bak'));
    fs.writeFileSync(alvo + '.novo', txt, 'utf8'); fs.renameSync(alvo + '.novo', alvo);
    log('Atualizado para a versão ' + m[1] + '. Reiniciando…'); process.exit(0);
  } catch (e) { log('Não consegui atualizar agora:', e.message); }
}

/* 1.0.3: marca a cópia por e-mail e confere. A caixinha do Forms não tem texto dentro: o nome dela é "Receipt" e a frase fica no aria-label. */
async function marcarRecibo(page) {
  const cx = page.locator('input[type="checkbox"][name="Receipt"], input[type="checkbox"][aria-label*="email de confirma" i], input[type="checkbox"][aria-label*="e-mail de confirma" i]').first();
  try { await cx.waitFor({ state: 'attached', timeout: 10000 }); } catch (_) { return false; }
  const ok = () => cx.isChecked().catch(() => false);
  for (const clicar of [() => cx.check({ timeout: 4000 }), () => cx.check({ force: true, timeout: 4000 }), () => cx.locator('xpath=..').click({ timeout: 4000 })]) {
    if (await ok()) break;
    try { await clicar(); } catch (_) {}
    await esperar(400);
  }
  return ok();
}

async function processar(ped) {
  const id = ped.id, d = ped.data, R = d.respostas || {}, teste = !!d.teste;
  log('Pedido', id, teste ? '(TESTE – não envia)' : '', 'dia', d.dia);
  await api('pegar', { id });
  const passo = p => api('passo', { id, passo: p }).catch(() => {});
  // fichas do app → pasta temporária
  const pasta = path.join(DADOS, 'anexos', id.replace(/\W/g, '_')); fs.rmSync(pasta, { recursive: true, force: true }); fs.mkdirSync(pasta, { recursive: true });
  const arqs = {};
  for (const a of (d.anexos || [])) {
    await passo('baixando ' + a.nome);
    const j = await api('arquivo', { id: a.asset });
    const f = path.join(pasta, String(a.nome || j.nome).replace(/[\\/:*?"<>|]/g, '-'));
    fs.writeFileSync(f, Buffer.from(j.b64, 'base64')); (arqs[a.grupo] = arqs[a.grupo] || []).push(f);
  }
  let ctx = null, print = '', page = null;
  try {
    await passo('abrindo o Forms');
    ctx = await abrir(!!CFG.visivel); page = ctx.pages()[0] || await ctx.newPage();
    await page.goto(FORMS, { waitUntil: 'domcontentloaded', timeout: 90000 });
    try { await page.waitForSelector('[data-automation-id="questionItem"]', { timeout: 60000 }); }
    catch (e) { if (/login\.microsoftonline|login\.live/.test(page.url())) throw Object.assign(new Error('LOGIN: o robô não está entrado na conta Microsoft. No DP002, dê dois cliques em LOGIN-FORMS.bat, entre com apoio.escada e feche a janela.'), { conferir: true }); throw new Error('o Forms não abriu (' + page.url().slice(0, 80) + ')'); }
    await esperar(1500);
    const feitos = new Set(), enviadas = [];
    for (let rodada = 0; rodada < 60; rodada++) {
      const qs = page.locator('[data-automation-id="questionItem"]'); const n = await qs.count(); let fez = false;
      for (let i = 0; i < n; i++) {
        const q = qs.nth(i);
        const tit = (await q.locator('[data-automation-id="questionTitle"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        if (!tit || feitos.has(tit)) continue;
        const r = regra(tit, R);
        if (!r) throw Object.assign(new Error('apareceu uma pergunta que o robô não conhece: "' + tit.slice(0, 120) + '". Nada foi enviado.'), { conferir: true });
        await passo('respondendo: ' + tit.slice(0, 60));
        try {
          if (r.tipo === 'radio') { await marcarRadio(q, r.valor); enviadas.push([tit, r.valor]); }
          else if (r.tipo === 'texto') { const v = await preencher(q, r.valor); enviadas.push([tit, v]); }
          else { await anexar(page, q, arqs[r.valor]); enviadas.push([tit, (arqs[r.valor] || []).map(f => path.basename(f)).join(', ')]); }
        } catch (e) { throw Object.assign(new Error('na pergunta "' + tit.slice(0, 80) + '": ' + String(e.message).split(/\n\s*Call log/i)[0].replace(/\u001b\[\d+m/g, '').trim() + '. Nada foi enviado.'), { conferir: true }); }
        feitos.add(tit); fez = true; await esperar(700); break;   // a resposta pode abrir perguntas novas: começa a varrer de novo
      }
      if (!fez) break;
    }
    // "Enviar-me um email de confirmação"
    await passo('marcando a cópia por e-mail');
    if (!(await marcarRecibo(page))) throw Object.assign(new Error('não consegui marcar "Enviar-me um email de confirmação de minhas respostas". Nada foi enviado.'), { conferir: true });
    enviadas.push(['Enviar-me um email de confirmação de minhas respostas', 'Marcado']);
    const shot = await page.screenshot({ fullPage: true }); try { print = (await api('print', { b64: shot.toString('base64'), nome: 'forms-' + d.dia + (teste ? '-teste' : '') + '.png' })).id; } catch (_) {}
    if (teste) { await api('resultado', { id, ok: false, status: 'CONFERIR', msg: 'TESTE: tudo preenchido (' + enviadas.length + ' respostas). Não enviei. Confira o print.', respostas: enviadas, print }); log('Teste concluído'); return; }
    await passo('enviando');
    await page.locator('[data-automation-id="submitButton"]').first().click();
    let ok = false;
    for (let s = 0; s < 60 && !ok; s++) {
      await esperar(1000);
      const txt = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
      if (/resposta foi enviada|sua resposta foi|foi enviad[oa] com sucesso|thanks|obrigad/i.test(txt) || await page.locator('[data-automation-id="thankYouMessage"]').count()) ok = true;
      else if (await page.locator('[role="alert"]').count() && s > 3) throw Object.assign(new Error('o Forms mostrou erro ao enviar (alguma resposta obrigatória). Nada foi enviado.'), { conferir: true });
    }
    if (!ok) throw Object.assign(new Error('cliquei em Enviar, mas não vi a confirmação do Forms. Confira no e-mail se chegou a confirmação antes de mandar de novo.'), { conferir: true });
    await api('resultado', { id, ok: true, msg: 'Forms enviado com ' + enviadas.length + ' respostas e e-mail de confirmação.', respostas: enviadas, print });
    log('Forms enviado', id);
  } catch (e) {
    log('ERRO', id, e.message);
    if (page && !print) { try { const shot = await page.screenshot({ fullPage: true }); print = (await api('print', { b64: shot.toString('base64'), nome: 'forms-' + d.dia + '-parou.png' })).id; } catch (_) {} }
    await api('resultado', { id, ok: false, status: e.conferir ? 'CONFERIR' : 'ERRO', msg: e.message, print }).catch(x => log('não consegui avisar o servidor', x.message));
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}


/* 1.0.2: um robô só. Ao ligar, fecha outro robô que tenha ficado ligado (o PARAR antigo não fechava o node) e corrige o PARAR.bat. */
const PARAR_BAT = ['@echo off', 'chcp 65001 >nul', 'cd /d "%~dp0"',
  `powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.ExecutablePath -like '*RoboFechamento*') -or ($_.CommandLine -like '*RoboFechamento*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>nul`,
  'echo Robo do Forms parado. Para ligar de novo: atalho "Robo Forms" na area de trabalho (ou reinicie o computador).', 'pause', ''].join('\r\n');
function umSo() {
  if (process.platform !== 'win32') return;
  const { execFileSync } = require('child_process');
  try {
    const cmd = `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.ProcessId -ne ${process.pid} -and $_.ExecutablePath -like '${BASE.replace(/'/g, "''")}*' -and $_.CommandLine -like '*robo.js*' -and $_.CommandLine -notlike '*--login*' } | ForEach-Object { $pp = Get-CimInstance Win32_Process -Filter \"ProcessId=$($_.ParentProcessId)\"; if ($pp -and $pp.Name -eq 'cmd.exe' -and $pp.ProcessId -ne ${process.ppid}) { Stop-Process -Id $pp.ProcessId -Force -ErrorAction SilentlyContinue }; Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`;
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', cmd], { encoding: 'utf8', windowsHide: true, timeout: 30000 }).trim();
    if (out) log('Fechei outro robô que estava ligado (processo ' + out.split(/\s+/).join(', ') + ').');
  } catch (e) { log('Não consegui conferir se há outro robô ligado:', e.message.slice(0, 120)); }
  try { const pb = path.join(BASE, 'PARAR.bat'); if (!fs.readFileSync(pb, 'utf8').includes('ExecutablePath')) fs.writeFileSync(pb, PARAR_BAT); } catch (_) {}
}

async function login() {
  console.log('\nVai abrir o Chrome do robô no Forms. Entre com a conta apoio.escada (se pedir) e FECHE a janela quando aparecer o Forms.\n');
  const ctx = await abrir(true); const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(FORMS).catch(() => {});
  await new Promise(r => ctx.on('close', r));
  console.log('Pronto. O robô usa este login daqui em diante.');
}

(async () => {
  if (process.argv.includes('--login')) return login();
  if (!CFG.servidorUrl || !CFG.chave) { log('Robô sem configuração: rode o INSTALAR.bat.'); process.exit(1); }
  log('Robô do Forms ' + VERSAO + ' iniciado em ' + os.hostname());
  umSo();
  await atualizar(); let ultAtu = Date.now();
  let falhas = 0;
  for (;;) {
    if (Date.now() - ultAtu > 3 * 3600000) { ultAtu = Date.now(); await atualizar(); }
    try {
      const j = await api('fila'); falhas = 0;
      for (const p of (j.pedidos || [])) await processar(p);
      if (process.env.UMA_VEZ) break;
    } catch (e) {
      falhas++; if (falhas === 1 || falhas % 20 === 0) log('Sem resposta do servidor:', e.message);
      if (e.codigo === 'CHAVE') { log('A chave do robô foi trocada. Rode o INSTALAR.bat de novo com um código novo do app.'); await esperar(10 * 60000); }
    }
    await esperar(INTERVALO);
  }
})();
