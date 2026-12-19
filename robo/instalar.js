// Instalador do robô do Forms: troca o código de 6 números (gerado no app) pela chave do robô e cria os atalhos.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), readline = require('readline');
const { spawnSync } = require('child_process');
const BASE = __dirname;
const pergunta = q => new Promise(ok => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, r => { rl.close(); ok(r.trim()); }); });
const ps = cmd => spawnSync('powershell', ['-NoProfile', '-Command', cmd], { stdio: 'ignore' });
function atalho(destino, alvo, args) { ps(`$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${destino}');$s.TargetPath='${alvo}';$s.Arguments='${String(args || '').replace(/'/g, "''")}';$s.WorkingDirectory='${BASE}';$s.Save()`); }
(async () => {
  console.log('\n========== ROBÔ DO FORMS – FECHAMENTO DE CAIXA – INSTALAÇÃO ==========');
  console.log('Computador: ' + os.hostname());
  const arq = path.join(BASE, 'config.json');
  let cfg = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {};
  if (!cfg.servidorUrl) {
    try { const t = await (await fetch('https://apoio-escada.github.io/fechamento-caixa/config.js?t=' + Date.now())).text(); const m = /API_URL\s*:\s*['"]([^'"]+)/.exec(t) || /API_URL\s*=\s*['"]([^'"]+)/.exec(t); if (m) cfg.servidorUrl = m[1]; } catch (e) {}
    if (!cfg.servidorUrl) { console.log('Não consegui ler o endereço do servidor do app (sem internet?). Rode de novo.'); process.exit(1); }
  }
  if (!cfg.chave) {
    console.log('\nNo app Fechamento de Caixa: ⚙ Configurações › "Robô do Forms" › Gerar código de instalação.');
    console.log('Ele mostra um CÓDIGO de 6 números (vale 15 minutos).\n');
    for (let t = 1; t <= 5; t++) {
      const codigo = (await pergunta('Digite o código: ')).replace(/\D/g, '');
      if (codigo.length !== 6) { console.log('O código tem 6 números.'); continue; }
      try {
        const r = await fetch(cfg.servidorUrl, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ robo: 1, acao: 'parear', codigo, pc: os.hostname() }) }).then(x => x.json());
        if (r && r.ok && r.chave) { cfg.chave = r.chave; console.log('OK: este computador foi autorizado.'); break; }
        console.log('Não deu: ' + ((r && (r.erro || r.msg)) || 'código inválido') + '.');
      } catch (e) { console.log('Sem resposta do servidor (' + e.message + ').'); }
      if (t === 5) { console.log('\nInstalação interrompida.'); process.exit(1); }
    }
  } else console.log('Este computador já estava autorizado.');
  fs.writeFileSync(arq, JSON.stringify(cfg, null, 2));
  fs.mkdirSync(path.join(BASE, 'dados'), { recursive: true });
  const desk = path.join(os.homedir(), 'Desktop'), menu = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), startup = path.join(menu, 'Startup');
  const psExe = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const oculto = `-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "Start-Process -FilePath '${path.join(BASE, 'INICIAR.bat')}' -WorkingDirectory '${BASE}' -WindowStyle Hidden"`;
  for (const d of [desk, menu]) { try {
    atalho(path.join(d, 'Robo Forms.lnk'), psExe, oculto); atalho(path.join(d, 'Robo Forms - Login.lnk'), path.join(BASE, 'LOGIN-FORMS.bat'));
    atalho(path.join(d, 'Robo Forms - Status.lnk'), path.join(BASE, 'STATUS.bat')); atalho(path.join(d, 'Robo Forms - Parar.lnk'), path.join(BASE, 'PARAR.bat')); } catch (_) {} }
  atalho(path.join(startup, 'Robo Forms Fechamento.lnk'), psExe, oculto);
  console.log('OK: o robô roda escondido e liga junto com o Windows. Atalhos "Robo Forms" na área de trabalho.');
  console.log('\nAgora vai abrir o Chrome do robô no Forms: entre com a conta apoio.escada (se pedir) e FECHE a janela.');
  await pergunta('Aperte Enter para abrir... ');
  spawnSync(process.execPath, [path.join(BASE, 'robo.js'), '--login'], { stdio: 'inherit', cwd: BASE });
  ps(`Start-Process -FilePath '${path.join(BASE, 'INICIAR.bat')}' -WorkingDirectory '${BASE}' -WindowStyle Hidden`);
  console.log('\nPronto! Robô do Forms ligado. No app, use "Testar preenchimento" na aba Envio para conferir sem enviar.');
})();
