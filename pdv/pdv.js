/* PDV Fechamento 1.8.0 (28/12/2026) – conferência do caixa pelo operador
 * Foto da fita → valores; bobina por forma de pagamento; sangrias, despesas, cheques, ajustes; envio para o Fechamento de Caixa. */
(() => {
const C = self.APP_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const fN = n => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fR = n => 'R$ ' + fN(Math.abs(n));
const pBR = s => { if (typeof s === 'number') return s; s = String(s ?? '').replace(/\s|R\$/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const v = parseFloat(s); return isFinite(v) ? r2(v) : null; };
const pad = n => String(n).padStart(2, '0');
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dBR = i => i ? i.slice(8, 10) + '/' + i.slice(5, 7) + '/' + i.slice(0, 4) : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const NORM = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
function toast(m) { const t = $('#toast'); t.textContent = m; try { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch (e) { } t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3800); }

const SOMAR_PADRAO = ['NOTAS A COBRAR', 'CTF', 'CTF BR', 'DEPOSITO DE CLIENTE', 'CHEQUE', 'REDE FROTA', 'AUTORIZACAO MANUAL', 'PICHILAU+'];
const FL = k => (CFG.fl || {})[k] !== false;   /* recurso ligado pelo gerente em ⚙ */
let CFG = { def: {}, tol: 1 }, PESSOA = {}, ENVIADOS = [], RECS = [], SOMAS = [], DESP = [], CAIXAS = null, COFL = [], META = null, RASC = [], ATRASO = 0, D = null, OFF = '';
/* celular = calculadora sempre à mão, com os caixas abertos; computador = anexar, imprimir na hora e tela de canto a canto */
const CEL = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent); let SEMLOGIN = false;
const PASSOS = ['Fita', 'Conferir', 'Sangrias', 'Ajustes', 'Enviar'];
const VAL = [['suprimento', 'Suprimento'], ['sangrias', 'Sangria'], ['informado', 'Valor informado'], ['sf', 'Sobra (+) ou falta (−)'], ['trocos', 'Troco em dinheiro'], ['dinheiro', 'Dinheiro de venda'], ['liquido', 'Líquido em dinheiro'], ['retiradas', 'Retiradas']];
/* os três últimos só aparecem se o gerente ligar em ⚙ (a leitura da foto continua usando os três, escondidos, para achar número lido errado) */
const OPC = ['dinheiro', 'liquido', 'retiradas'], vis = () => VAL.filter(([k]) => !OPC.includes(k) || (CFG.campos || {})[k]);
const TIPOS_AJ = [['SANGRIA', 'Sangria com valor errado'], ['SANGRIA_FALTOU', 'Esqueci de lançar a sangria'], ['DINHEIRO_FALTOU', 'Esqueci de informar o dinheiro'], ['SUPRIMENTO', 'Suprimento não lançado ou errado'], ['TELA', 'Venda que voltou pra tela / forma de pagamento errada'], ['OUTRO', 'Outro ajuste']];

const rotAj = t => (TIPOS_AJ.find(x => x[0] === t) || TIPOS_AJ[TIPOS_AJ.length - 1])[1];
/* dinheiro que existe e não foi registrado: valor informado 0,00 e falta (liga/desliga e valor mínimo em ⚙) */
const FALTOU = ['SANGRIA_FALTOU', 'DINHEIRO_FALTOU'], pedido = d => r2((d.ajustes || []).filter(x => FALTOU.includes(x.tipo)).reduce((t, x) => t + (x.valor || 0), 0)), depoisAj = d => r2((d.val.sf || 0) + pedido(d));
const esqMin = () => +(CFG.fl || {}).esqueciMin || 50;
const talvezEsqueceu = d => FL('esqueci') && !d.val.informado && d.val.sf <= -esqMin() && !d.faltaMesmo && !(d.ajustes || []).some(x => FALTOU.includes(x.tipo));
const cartaoEsq = () => `<div class="card esq"><h3>Faltou registrar dinheiro?</h3><p style="margin:0 0 12px">O valor informado está 0,00 e aparece <b>falta de ${fR(D.val.sf)}</b>. Se o dinheiro existe, peça o ajuste aqui.</p><button class="btn larga" data-esq="SANGRIA_FALTOU">Esqueci a sangria do fechamento</button><button class="btn alt larga" data-esq="DINHEIRO_FALTOU">Esqueci de informar o dinheiro</button><button class="btn alt larga" data-esq="">Não esqueci, falta mesmo</button></div>`;
function ligaEsq() { $$('[data-esq]').forEach(b => b.onclick = () => { if (!b.dataset.esq) { D.faltaMesmo = true; salva(); pinta(); return; } dlgItem('ajustes', -1, { tipo: b.dataset.esq, valor: r2(-D.val.sf) }); }); }

/* ---------- guarda no aparelho (rascunho e fotos) ---------- */
let dbp = null;
const idb = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('pdv-fechamento', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rasc'); r.result.createObjectStore('blob'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const op = async (loja, modo, f) => { const b = await idb(); return new Promise((ok, no) => { const t = b.transaction(loja, modo), q = f(t.objectStore(loja)); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
const URLS = new Map();
async function guardaBlob(b) { const k = uid(); URLS.set(k, URL.createObjectURL(b)); await op('blob', 'readwrite', s => s.put(b, k)); return k; }
const ehPdf = f => /pdf/i.test(f.mime || '');
async function urlDe(x) { const c = x.k || x.asset; if (URLS.has(c)) return URLS.get(c); let b = x.k ? await op('blob', 'readonly', s => s.get(x.k)) : null; if (!b && x.asset) { const j = await api('pdvBaixar', { id: x.asset }); const t = atob(j.b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); b = new Blob([u], { type: j.mime }); } if (!b) return ''; const u = URL.createObjectURL(b); URLS.set(c, u); return u; }
let ts = null; function salva() { if (!D) return; D.mexido = Date.now(); const id = D.id, foto = JSON.parse(JSON.stringify(D)); clearTimeout(ts); ts = setTimeout(() => op('rasc', 'readwrite', s => s.put(foto, id)).catch(() => toast('O aparelho está sem espaço para guardar o rascunho.')), 150); }
async function lerRasc() { try { const TD = (await op('rasc', 'readonly', s => s.getAll())) || []; for (const x of TD) if (Date.now() - (x.mexido || 0) > 4 * 86400000 || (x.corrige && String(x.dono) === String(PESSOA.codigo) && ENVIADOS.some(e => e.id === x.corrige && !e.aberto))) await apagaRasc(x);   /* nada antigo fica no aparelho */
  RASC = ((await op('rasc', 'readonly', s => s.getAll())) || []).filter(x => String(x.dono) === String(PESSOA.codigo)).sort((a, b) => b.mexido - a.mexido); } catch (e) { RASC = []; } }
const todasFotos = d => [...(d.fotos || []), ...(d.assinada || []), ...d.despesas.flatMap(x => x.fotos), ...d.formas.flatMap(x => x.fotos || []), ...(d.cheques || []).filter(c => !c.forma).flatMap(x => x.fotos), ...d.ajustes.flatMap(x => [...x.fotos, ...(x.audio ? [x.audio] : [])])];
async function apagaRasc(d) { clearTimeout(ts); await op('rasc', 'readwrite', s => s.delete(d.id)); for (const f of todasFotos(d)) if (f.k) await op('blob', 'readwrite', s => s.delete(f.k)).catch(() => { }); }

/* ---------- servidor ---------- */
/* aberto pelo painel do Banho (?somar=1&de=banho): usa o login que a pessoa já fez lá */
const QS = new URLSearchParams(location.search), SOMAR = QS.has('somar'); let DOBANHO = '';
if (QS.get('de') === 'banho') try { DOBANHO = (JSON.parse(localStorage.getItem('banho_lu') || '{}')).tok || ''; } catch (e) { }
const sess = () => DOBANHO ? { tok: DOBANHO } : LU.sessao();
/* modo local (?local=1): calculadora pré-fechamento do Banho sem o app Fechamento de Caixa. Nada vai para servidor: fica neste computador, separado por posto e usuário */
const LOCAL = SOMAR && QS.has('local'); let EU = {}; if (LOCAL) try { EU = JSON.parse(localStorage.getItem('banho_calc') || '{}'); } catch (e) { }
function apiLocal(acao, b) {
  const K0 = `pdv-local-${EU.posto || ''}-${EU.u || ''}`, ag = new Date().toLocaleString('sv-SE').replace(' ', 'T'), lim = new Date(Date.now() - 3 * 86400000).toLocaleString('sv-SE').replace(' ', 'T'); let F = []; try { F = JSON.parse(localStorage.getItem(K0) || '[]'); } catch (e) { }
  F = F.map(f => ({ ...f, lotes: f.lotes.filter(l => l.em > lim), antes: f.antes.filter(l => l.em > lim) })).filter(f => f.lotes.length || f.antes.length);
  if (acao === 'pdvSoma') { let f = F.find(x => mesmaF(x, b)); if (!f) { f = { cod: b.cod || null, nome: b.nome, lotes: [], antes: [] }; F.push(f); } if (!f.lotes.some(l => l.id === b.id)) { if (b.modo === 'troca') { f.antes = b.antes || []; f.lotes = b.itens.length ? [{ id: b.id, em: ag, itens: b.itens }] : []; } else f.lotes.push({ id: b.id, em: ag, itens: b.itens }); } }
  if (acao === 'pdvLimpa') F = [];
  F = F.filter(f => f.lotes.length || f.antes.length); try { localStorage.setItem(K0, JSON.stringify(F)); } catch (e) { throw new Error('Este computador está sem espaço para guardar a soma.'); }
  return { ok: true, somas: F, lista: [], pessoa: { codigo: `${EU.posto || ''}-${EU.u || ''}`, nome: EU.nome || EU.u || '' }, cfg: { def: {}, formas: {} } };
}
async function api(acao, dados) {
  if (LOCAL) return apiLocal(acao, dados || {});
  const s = sess(); if (!s) throw new Error('Entre com o seu código.'); let r, j;
  try { r = await fetch(C.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action: acao, tok: s.tok }, dados || {})) }); } catch (e) { const x = new Error('Sem internet agora. O que você fez está guardado no aparelho.'); x.off = true; throw x; }
  try { j = await r.json(); } catch (e) { throw new Error('O servidor não respondeu direito. Tente de novo.'); }
  if (j.erro === 'SESSAO' && DOBANHO) { DOBANHO = ''; if (LU.sessao() || await LU.entrar()) return api(acao, dados); }
  if (j.erro === 'SESSAO') { await LU.expirou(); location.reload(); throw new Error(j.msg); }
  if (j.ok === false) { const x = new Error(j.msg || j.erro); x.cod = j.erro; x.senha = !!j.senha; x.lista = j.lista; throw x; } return j;
}

/* ---------- regras ---------- */
const soma = f => r2((f.itens || []).reduce((s, x) => s + x, 0));
/* o gerente define cada forma (somar, não precisa, é a mesma que outra); sem definição vale o padrão */
const defDe = n => CFG.def[NORM(n).replace(/\s+/g, ' ').trim()] || null;
const sabida = n => { n = NORM(n).replace(/\s+/g, ' ').trim(); return !!defDe(n) || LEITOR.FORMAS.some(x => NORM(x[1]).replace(/\s+/g, ' ').trim() === n); };
function certa(f) { const d = defDe(f.nome); if (d) { f.nova = false; if (d.m === 'igual' && d.de) { const k = LEITOR.FORMAS.find(x => x[1] === d.de); f.nome = d.de; if (k && k[0]) f.cod = k[0]; } } else if (f.nova && sabida(f.nome)) f.nova = false; return f; }
const precisa = f => { const d = defDe(f.nome); if (d) return d.m === 'somar'; if (f.nova) return true; const n = NORM(f.nome).trim(); return SOMAR_PADRAO.some(x => { x = NORM(x).trim(); return x === n || (/^(CHEQUE|AUTORIZACAO MANUAL|DEPOSITO)/.test(x) && n.startsWith(x)); }); };
function estado(f) { if (f.papel) return { c: 'ok', t: 'Conferido fora do app' }; if (!f.itens.length) return { c: '', t: precisa(f) ? 'Tocar para somar' : 'Opcional' }; const d = r2(soma(f) - f.total);
  if (Math.abs(d) < 0.005) return { c: 'ok', t: 'Bateu', d }; if (Math.abs(d) < CFG.tol) return { c: 'ok', t: `Bateu (dif. ${fR(d)})`, d }; return { c: 'bad', t: (d < 0 ? 'Falta ' : 'Passou ') + fR(d), d }; }
const E1 = v => r2(v.suprimento + v.dinheiro - v.trocos - v.sangrias - v.retiradas), okV = v => VAL.every(([k]) => v[k] != null);
function contaFecha(v) { return okV(v) && Math.abs(E1(v) - v.liquido) < 0.005 && Math.abs(r2(v.informado - v.liquido) - v.sf) < 0.005; }
const situ = d => contaFecha(d.val) ? 'ok' : !okV(d.val) || OPC.some(k => !(CFG.campos || {})[k] && d.duvida.includes(k)) ? '' : 'bad';
/* o número da forma vai sempre na frente do nome, na tela e no papel: "2 NOTAS A COBRAR" */
const nf = x => { if (!x || !x.nome) return ''; const c = x.cod || (LEITOR.FORMAS.find(z => z[0] && NORM(z[1]).trim() === NORM(x.nome).trim()) || [])[0]; return (c ? c + ' ' : '') + x.nome; };
const rot = nf;
const cara = sf => sf == null ? '' : sf >= 0 ? '😄' : '🤔';
const quanto = sf => sf == null ? '' : sf > 0 ? 'Sobra' : sf < 0 ? 'Falta' : 'Certinho';
const faltaCampo = () => { const f = []; if (!D.cod) f.push('número do turno'); if (!/^\d{4}-\d{2}-\d{2}$/.test(D.data || '')) f.push('data'); for (const [k, n] of vis()) if (D.val[k] == null) f.push(n.toLowerCase()); return f; };
/* número do turno com cara de errado: curto demais (pedaço do número) ou muito longe dos últimos turnos da própria pessoa */
const turnoRuim = d => { if (!FL('turnoConf') || !d || !d.cod || d.turnoOk === d.cod) return ''; const t = String(d.cod); if (t.length < 4) return `O número do turno (${t}) parece incompleto. Olhe na fita e digite o número inteiro.`;
  const u = Math.max(0, ...ENVIADOS.filter(e => e.id !== d.id && String(e.cod).length >= 4).map(e => +e.cod || 0)); return u && Math.abs(d.cod - u) > 400 ? `O número do turno (${t}) está muito longe do seu último, que foi ${u}. Confira na fita.` : ''; };
const passoOk = i => i === 0 ? !faltaCampo().length && !turnoRuim(D) : i === 1 ? D.formas.length > 0 && D.formas.filter(precisa).every(f => estado(f).c === 'ok') : i === 2 ? D.sangrias.every(s => s.visto) && D.viu > 2 : i === 3 ? D.viu > 3 : false;

function novo() { return { id: '', rid: uid(), dono: PESSOA.codigo, criado: new Date().toISOString(), passo: 0, viu: 0, data: '', cod: null, caixa: null, turno: null, abertura: '', fechamento: '', nomeFita: '', val: Object.fromEntries(VAL.map(([k]) => [k, null])), lido: {}, duvida: [], sangrias: [], opnf: [], formas: [], fotos: [], despesas: [], cheques: [], ajustes: [], obs: '' }; }

/* ---------- moldura ---------- */
function moldura() {
  const dentro = !!D; $('#passos').hidden = !dentro; $('#rodape').hidden = !dentro; const pl = $('#placar'); pl.hidden = !dentro || D.val.sf == null;
  topo(); $('#sub').textContent = dentro ? (D.cod ? 'Turno ' + D.cod : 'Turno novo') + (D.data ? ' · ' + dBR(D.data) : '') : 'Escada BR';
  if (!dentro) return; const sf = D.val.sf; pl.className = sf < 0 ? 'falta' : 'sobra'; pl.innerHTML = `<i aria-hidden="true">${cara(sf)}</i><b><small>${quanto(sf)}</small>${fR(sf || 0)}</b>`;
  $('#passos').innerHTML = PASSOS.map((p, i) => `<li ${i === D.passo ? 'aria-current="step"' : ''} class="${passoOk(i) ? 'feito' : ''}"><button data-p="${i}">${p}</button></li>`).join('');
  $$('#passos button').forEach(b => b.onclick = () => ir(+b.dataset.p));
  $('#rodape').innerHTML = `<div><button class="btn alt" id="bVolta">${D.passo ? 'Voltar' : 'Sair'}</button>${D.passo < 4 ? `<button class="btn p" id="bVai">Continuar: ${D.passo === 2 ? 'ajustes' : PASSOS[D.passo + 1].toLowerCase()}</button>` : '<button class="btn orange p" id="bEnvia">Assinar e enviar</button>'}${podeCel() ? '<button class="btn alt" id="bCel">📱 Continuar no celular</button>' : ''}</div>`; if ($('#bCel')) $('#bCel').onclick = e => proCelular(e.currentTarget);
  $('#bVolta').onclick = () => D.passo ? ir(D.passo - 1) : inicio(); if ($('#bVai')) $('#bVai').onclick = () => { const tr = D.passo === 0 && (D.fotos.length || D.manual || (D.arquivos || []).length) ? turnoRuim(D) : ''; if (tr && !$('#tOk')) { pinta(); } if (tr) { const i = $('[data-c=cod]'); i.scrollIntoView({ block: 'center' }); i.focus(); i.select(); return toast('Confira o número do turno.'); } ir(D.passo + 1); }; if ($('#bEnvia')) $('#bEnvia').onclick = enviar;
}
function ir(p) { D.passo = p; if (p === 1) { juntaPre(); juntaDesp(); buscaPre(); } D.viu = Math.max(D.viu, p); salva(); pinta(); window.scrollTo(0, 0); }
function pinta() { if (SEMLOGIN) return telaSemLogin(); if (NASOMA) return telaSomas(); if (!D) return telaInicio(); clearInterval(tkV); VENDO = null; [pFita, pConferir, pSangrias, pOutros, pEnviar][D.passo](); moldura(); poeFotos(); }
function poeFotos() { $$('img[data-f]').forEach(async i => { try { const u = await urlDe(JSON.parse(i.dataset.f)); if (u) i.src = u; } catch (e) { i.alt = 'Foto não abriu'; } i.onclick = () => verFoto(i.src); }); $$('video').forEach(v => { v.oncontextmenu = e => e.preventDefault(); }); $$('[data-pdf]').forEach(b => b.onclick = async () => { try { const f = JSON.parse(b.dataset.pdf), u = await urlDe(f); const pg = await LEITOR.verPdf(await (await fetch(u)).blob()); const d = $('#dlg'); if (d.open) { toast('Salve ou feche esta janela para ver o PDF'); return; } d.innerHTML = `${pg.map(x => `<img class="gr" src="${x}" alt="Página do PDF">`).join('')}<form method="dialog"><button class="btn larga" style="margin-top:12px">Fechar</button></form>`; d.showModal(); } catch (e) { toast('Não consegui abrir o PDF'); } }); $$('audio[data-f]').forEach(async a => { try { a.src = await urlDe(JSON.parse(a.dataset.f)); } catch (e) { } }); }
const fig = (f, tira) => `<figure>${ehPdf(f) ? `<button class="pdfi" data-pdf="${h(JSON.stringify({ k: f.k, asset: f.asset }))}" aria-label="Abrir PDF">PDF<small>${h(String(f.nome || '').slice(0, 24))}</small></button>` : `<img data-f="${h(JSON.stringify({ k: f.k, asset: f.asset }))}" alt="Foto">`}${tira ? `<button ${tira} class="fx" aria-label="Tirar este arquivo">✕</button>` : ''}</figure>`;
function verFoto(u) { if (!u) return; const d = $('#dlg'); d.innerHTML = `<img class="gr" src="${u}" alt="Foto ampliada"><form method="dialog"><button class="btn larga" style="margin-top:12px">Fechar</button></form>`; d.showModal(); }
async function reduz(f) { let b; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { b = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Esta foto não abriu. Tire outra.')); i.src = URL.createObjectURL(f); }); } const k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)); }
const botoesFoto = (id, rot) => `<div class="row"><button type="button" class="btn" data-cam="${id}">📷 ${rot || 'Tirar foto'}</button>${FL('anexar') ? `<label class="btn alt">📎 Anexar foto ou PDF<input type="file" accept="${ARQ.ACEITA}" multiple data-foto="${id}"></label>` : ''}</div>`;
/* câmera do app (não salva na galeria) e anexos (foto, PDF, ZIP ou RAR): os dois caem na mesma função */
function ligaFotos(id, raiz, faz) { $$(`[data-cam="${id}"]`, raiz).forEach(b => b.onclick = async () => { const fs = await ARQ.camera(id === 'fita'); if (fs.length) faz(fs); }); $$(`[data-foto="${id}"]`, raiz).forEach(q => q.onchange = async () => { const fs = [...q.files]; q.value = ''; if (!fs.length) return; const { itens, ruins } = await ARQ.expandir(fs); if (ruins.length) toast(ruins.join(' · ')); if (itens.length) faz(itens); }); }
async function addFotos(lista, fs) { for (const f of fs) { try { if (ehPdf({ mime: f.type })) { if (f.size > 11e6) throw new Error('PDF maior que 11 MB.'); lista.push({ k: await guardaBlob(f), mime: 'application/pdf', nome: f.name }); } else lista.push({ k: await guardaBlob(await reduz(f)), mime: 'image/jpeg' }); } catch (e) { toast(e.message || 'Este arquivo não abriu. Tente outro.'); } } salva(); }

/* ---------- início ---------- */
async function inicio() { NASOMA = false; D = null; VENDO = null; limpaVencidos(); await lerRasc(); telaInicio(); moldura(); window.scrollTo(0, 0); }
const agoraSrv = () => Date.now() + ATRASO, em = iso => iso ? new Date(iso.length < 20 ? iso + '-03:00' : iso).getTime() : 0, hm = iso => iso.slice(11, 16);
let tkIni = null;
function telaInicio() {
  const st = { ENVIADO: ['', 'Aguardando validação'], DEVOLVIDO: ['bad', 'Voltou para corrigir'], CONFERIDO: ['ok', 'Validado'], EXCLUIDO: ['', 'Excluído pelo gerente'] }, CH = ENVIADOS.filter(e => e.status === 'RECEBIDO' && !RASC.some(r => r.corrige === e.id)), EV = ENVIADOS.filter(e => e.status !== 'RECEBIDO');
  $('#tela').innerHTML = `<h2>Olá, ${h((PESSOA.nome || '').split(' ')[0].toLowerCase().replace(/^./, c => c.toUpperCase()))}</h2><p class="lead">${FIM ? 'Turno do banho fechado. Agora feche o turno no B2Click e anexe o PDF aqui.' : CEL && FL('calcCel') && FL('somar') ? 'Some, lance despesa ou feche o seu caixa.' : 'Fechou o turno no B2Click? Anexe o PDF ou fotografe a fita e confira aqui.'}</p>
   ${AVISO ? `<div class="aviso ok">${AVISO}</div>` : ''}${OFF ? `<div class="aviso">${h(OFF)}</div>` : ''}
   ${CH.map(e => `<div class="card chegou"><b>📄 O fechamento do turno ${h(e.cod)} já chegou</b><div class="small muted">${dBR(e.data)} · enviado pelo computador do caixa. Só você vê.</div><button class="btn orange larga" data-c="${h(e.id)}" style="margin-top:10px">Conferir este turno</button>${btImp(e) ? `<div style="margin-top:8px">${btImp(e)}</div>` : ''}</div>`).join('')}
   ${calcHtml()}
   ${anexaHtml(CH.length)}
   ${cofreHtml()}${despHtml()}
   ${FL('somar') && (!CEL || !FL('calcCel') || SOMAS.length) ? `<button class="btn alt larga" id="bSomas" style="margin-bottom:16px">🧮 ${CEL && FL('calcCel') ? 'Somas salvas' : 'Adiantar soma'}${SOMAS.length ? ` (${SOMAS.length} forma${SOMAS.length > 1 ? 's' : ''} já com soma)` : ''}</button>` : ''}
   ${RASC.length ? `<div class="card"><h3>Para terminar</h3>${RASC.map((r, i) => `<div class="li"><div class="grow"><b>${r.cod ? 'Turno ' + h(r.cod) : 'Turno sem número'}</b><div class="small muted">${r.data ? dBR(r.data) + ' · ' : ''}parou em ${PASSOS[r.passo].toLowerCase()}</div></div>${btImp(r)}<button class="btn sm" data-r="${i}">Continuar</button><button class="btn sm danger" data-x="${i}" aria-label="Apagar rascunho">Apagar</button></div>`).join('')}</div>` : ''}
   ${RECS.length ? `<div class="card"><h3>Recados</h3>${RECS.slice(0, 5).map(recHtml).join('')}${RECS.some(x => !x.visto) ? '<button class="btn sm" id="rcLi" style="margin-top:10px">Marcar como lido</button>' : ''}</div>` : ''}
   <div id="lugarMeta">${metaHtml()}</div>
   <div class="card"><h3>Meus fechamentos</h3>${EV.length ? EV.map(e => { const s = st[e.status] || ['', e.status], min = Math.ceil((em(e.ver_ate) - agoraSrv()) / 60000), ve = e.aberto && e.status === 'ENVIADO' && min > 0, aj = e.ajuste_ate && em(e.ajuste_ate) > agoraSrv();
     return `<div class="env"><div class="row" style="flex-wrap:nowrap"><span style="font-size:34px;line-height:1" aria-hidden="true">${cara(e.val.sf) || '🗑'}</span><div class="grow"><b>Turno ${h(e.cod)}</b> <span class="muted small">${dBR(e.data)}</span><div class="${e.val.sf < 0 ? 'neg' : 'pos'}" style="font-weight:600">${quanto(e.val.sf)}${e.val.sf ? ' ' + fR(e.val.sf) : ''}</div></div><span class="pill ${s[0]}">${s[1]}</span></div>
      ${e.mensagem ? `<div class="recado"><b>Mensagem do gerente</b><br>${h(e.mensagem)}</div>` : ''}${e.status === 'DEVOLVIDO' && e.motivo && e.motivo !== e.mensagem ? `<div class="recado"><b>Corrigir:</b> ${h(e.motivo)}</div>` : ''}
      <div class="row">${ve ? `<button class="btn sm" data-ver="${h(e.id)}">Ver por mais ${min} min</button>` : ''}${e.aberto ? btImp(e) : ''}${e.status === 'DEVOLVIDO' ? `<button class="btn sm orange" data-c="${h(e.id)}">Corrigir</button>` : ''}${aj ? `<button class="btn sm alt" data-aj="${h(e.id)}">+ Ajuste esquecido (até ${hm(e.ajuste_ate)} de ${e.ajuste_ate.slice(8, 10)}/${e.ajuste_ate.slice(5, 7)})</button>` : ''}</div></div>`; }).join('') : '<p class="muted" style="margin:0">Depois de enviar, aqui você acompanha se sobrou ou faltou, se foi validado e a mensagem do gerente.</p>'}</div>`;
  ligaReimp([...RASC, ...ENVIADOS]); ligaCofre(); ligaCalcIni(); ligaAnexa(); ligaDesp();
  if ($('#bSomas')) $('#bSomas').onclick = () => { telaSomas(); scrollTo(0, 0); };
  ligaRecados($('#tela')); poeFotos(); if ($('#rcLi')) $('#rcLi').onclick = () => { viuRecados(RECS); telaInicio(); };
  if ($('#bNovo')) $('#bNovo').onclick = () => { D = novo(); D.id = D.rid; PARTES = []; pinta(); };
  $$('[data-r]').forEach(b => b.onclick = () => { D = RASC[+b.dataset.r]; PARTES = []; pinta(); });
  $$('[data-x]').forEach(b => b.onclick = async () => { if (!b.dataset.c1) { b.dataset.c1 = 1; b.textContent = 'Apagar mesmo'; return; } await apagaRasc(RASC[+b.dataset.x]); inicio(); });
  $$('[data-c]').forEach(b => b.onclick = () => corrigir(ENVIADOS.find(e => e.id === b.dataset.c)));
  $$('[data-ver]').forEach(b => b.onclick = () => telaVer(ENVIADOS.find(e => e.id === b.dataset.ver)));
  $$('[data-aj]').forEach(b => b.onclick = () => dlgItem('depois', b.dataset.aj));
  clearTimeout(tkIni); const px = EV.filter(e => e.aberto && e.status === 'ENVIADO').map(e => em(e.ver_ate) - agoraSrv()); if (px.length) tkIni = setTimeout(async () => { if (D) return; const venceu = px.some(x => x <= 60000); if (venceu) { limpaVencidos(); try { await atualiza(); } catch (e) { } } if (!D && !$('#dlg').open && !VENDO) telaInicio(); }, Math.max(1000, Math.min(60000, ...px)));
}
/* ---------- 1.8.0: calculadora do celular, com os caixas abertos ---------- */
const FIM = QS.has('fim'); let PC = '', PCLOCAL = '', AVISO = '';
const mesmaP = (a, b) => { const x = NORM(a).trim().split(/\s+/).slice(0, 2).join(' '); return !!x && x === NORM(b).trim().split(/\s+/).slice(0, 2).join(' '); };
const souEu = c => c.codigo ? String(c.codigo) === String(PESSOA.codigo) : mesmaP(c.nome, PESSOA.nome);
const nomeB = n => String(n || '').toLowerCase().split(/\s+/).slice(0, 2).join(' ').replace(/(^|\s)\S/g, c => c.toUpperCase());
/** Turno aberto vem do Banho; fechamento anexado e não terminado vem daqui. Só nomes. */
async function buscaCaixas() {
  if (!FL('calcCel') || !FL('somar')) return; const [a, b] = await Promise.all([bServ('soma_caixas').then(j => j.caixas || []).catch(() => null), api('pdvCaixas').then(j => j.caixas || []).catch(() => [])]);
  const L = (a || []).map(c => ({ ...c, aberto: true })); for (const c of b) { const j = L.find(x => (x.codigo && x.codigo === c.codigo) || mesmaP(x.nome, c.nome)); if (j) { j.fecha = true; j.codigo = j.codigo || c.codigo; } else L.push({ ...c, fecha: true }); }
  CAIXAS = L; if (!D && !NASOMA && !K && !VENDO && $('#cxs')) { $('#cxs').innerHTML = chipsCx(); ligaCalcIni(); }
}
function chipsCx() {
  const L = (CAIXAS || []).slice(), i = L.findIndex(souEu), eu = i >= 0 ? L.splice(i, 1)[0] : { nome: PESSOA.nome, codigo: PESSOA.codigo };
  return `<button data-cxe="eu" class="eu"><b>${h(nomeB(PESSOA.nome) || 'Meu caixa')}</b><small>${eu.fecha || RASC.length ? 'fechamento para terminar' : eu.aberto ? 'aberto às ' + h(eu.desde || '') : 'meu caixa'}</small></button>${L.map((c, k) => `<button data-cxe="${h(c.codigo || '')}" data-n="${h(nomeB(c.nome))}"><b>${h(nomeB(c.nome))}</b><small>${c.fecha ? 'fechamento para terminar' : 'aberto às ' + h(c.desde || '')}</small></button>`).join('')}${CAIXAS ? '' : '<span class="small muted">Procurando os caixas abertos…</span>'}`;
}
const LOGOC = '<span class="calogo" aria-hidden="true">🧮</span>';
function calcHtml() { return !CEL || LOCAL || !FL('calcCel') || !FL('somar') ? '' : `<div class="card calcc"><div class="cl">${LOGOC}<div><h3>Calculadora</h3><span class="small muted">De qual caixa é a soma?</span></div></div><div class="cxs" id="cxs">${chipsCx()}</div><button class="btn alt larga" id="bLivre">Calcular sem salvar</button></div>`; }
function ligaCalcIni() { if ($('#bLivre')) $('#bLivre').onclick = abreLivre; $$('[data-cxe]').forEach(b => b.onclick = () => b.dataset.cxe === 'eu' ? abreMinha() : trocaCaixa(b.dataset.cxe, b.dataset.n)); }
const pendente = () => { const e = ENVIADOS.find(x => x.status === 'RECEBIDO' && x.aberto && !RASC.some(r => r.corrige === x.id)); return e ? { cod: e.cod, vai: () => corrigir(e) } : RASC.length ? { cod: RASC[0].cod, vai: () => { D = RASC[0]; PARTES = []; pinta(); } } : null; };
function perguntaContinua(depois) {
  const p = pendente(); if (!p || $('#dlg').open) { if (depois && !p) depois(); return; } const d = $('#dlg');
  d.innerHTML = `<h3>Continuar o fechamento${p.cod ? ' do turno ' + h(p.cod) : ''}?</h3><p>O fechamento deste turno já foi anexado e falta conferir e enviar.</p><div class="row"><button class="btn orange grow" id="pcS" style="min-height:58px;font-size:19px">Sim</button><button class="btn alt grow" id="pcN" style="min-height:58px;font-size:19px">Não</button></div>`; d.showModal();
  $('#pcS').onclick = () => { d.close(); p.vai(); window.scrollTo(0, 0); }; $('#pcN').onclick = () => { d.close(); if (depois) depois(); };
}
function abreMinha() { perguntaContinua(() => abreSoma(andam() || { cod: null, nome: '', itens: [], antes: [] })); }
function abreLivre() { calculadora({ cod: null, nome: '', itens: [], antes: [], papel: false, total: null, ok: true }, true, true); }
/* caixa de outra pessoa só com a senha dela: um operador nunca vê o caixa do outro */
function trocaCaixa(cod, nome) {
  const d = $('#dlg'); d.innerHTML = `<h3>Caixa de ${h(nome)}</h3><p>Este celular está com o seu login. Para somar no caixa de ${h(nome)}, essa pessoa precisa entrar com a senha dela.</p><button class="btn larga" id="tcS">Entrar como ${h(nome)}</button><button class="btn alt larga" id="tcL" style="margin-top:8px">Calcular sem salvar</button><button class="btn alt larga" id="tcX" style="margin-top:8px">Voltar</button>`; d.showModal();
  $('#tcX').onclick = () => d.close(); $('#tcL').onclick = () => { d.close(); abreLivre(); }; $('#tcS').onclick = async e => { e.target.disabled = true; try { if (cod) localStorage.setItem('pich_lu_ultimo', cod); else localStorage.removeItem('pich_lu_ultimo'); sessionStorage.setItem('pdv-entrar', '1'); } catch (x) { } await LU.sair(true); location.reload(); };
}
function telaSemLogin() {
  $('#sub').textContent = 'Escada BR'; $('#tela').innerHTML = `<div class="card calcc"><div class="cl">${LOGOC}<div><h3>Calculadora</h3><span class="small muted">Entre para somar no seu caixa ou calcule sem salvar.</span></div></div><button class="btn orange larga" id="slE" style="min-height:58px">Entrar com o meu código</button><button class="btn alt larga" id="bLivre" style="margin-top:10px">Calcular sem salvar</button></div>`;
  $('#bLivre').onclick = abreLivre; $('#slE').onclick = async () => { if (await LU.entrar()) location.reload(); };
}
/* botões sempre no alto: calculadora (celular) e anexar o PDF */
function topo() {
  let b = $('#bCalcT'); if (!b) { b = document.createElement('button'); b.id = 'bCalcT'; b.className = 'bt'; b.textContent = '🧮'; b.setAttribute('aria-label', 'Calculadora'); $('#bApps').before(b); b.onclick = () => { if (K) return; if (SEMLOGIN || D) return abreLivre(); NASOMA = false; VENDO = null; telaInicio(); moldura(); window.scrollTo(0, 0); }; } b.hidden = !CEL || LOCAL || !FL('calcCel');
  $('#bApps').hidden = !!DOBANHO || SOMAR || (CEL && !!D);   /* no fechamento, o espaço do alto é da sobra ou falta */
  let a = $('#bAnxT'); if (!a) { a = document.createElement('label'); a.id = 'bAnxT'; a.className = 'bt anx'; a.innerHTML = `<span>📄 Anexar PDF</span><input type="file" aria-label="Anexar o PDF do fechamento" accept="${ARQ.ACEITA}" multiple>`; $('#bApps').before(a); const q = $('input', a); q.onchange = () => { const f = [...q.files]; q.value = ''; if (f.length) anexa(f); }; } a.hidden = CEL || LOCAL || SOMAR || SEMLOGIN || !FL('anexar') || !(D || NASOMA);
}
/* dois botões grandes do celular; no "sem salvar", imprimir e apagar */
const linhaImp = () => FL('imprimirSoma') ? `<button class="limp" id="kIc">🖨 ${CUPOM.tipo() === 'nao' ? 'Não vai imprimir' : CUPOM.nome() ? 'Sai em <b>' + h(CUPOM.nome()) + '</b>' : 'Escolher a impressora'}<u>trocar</u></button>` : '';
function botoesCel(f) {
  if (K.livre) return `${f.itens.length ? linhaImp() : ''}<div class="kb kcel"><button id="kLi">🖨 Imprimir</button><button id="kLa">🗑 Apagar</button></div>`;
  return `${f.itens.length ? linhaImp() : ''}<div class="kb kcel">${FL('despCalc') ? '<button id="kDe">🧾 Lançar despesa</button>' : ''}<button id="kF">💾 Salvar soma</button><button id="kR" aria-label="Reiniciar soma" title="Reiniciar soma">↺</button></div>`;
}
function ligaCel() {
  const ce = K.livre || (K.pre && CEL && FL('calcCel')); if (!ce) return; const fecha = () => !K.t || soma1();
  if ($('#kIc')) $('#kIc').onclick = trocaImp; if (!K.livre && $('#kF')) $('#kF').onclick = () => salvaSoma(FL('imprimirSoma')); if ($('#kDe')) $('#kDe').onclick = () => { if (fecha()) dlgDesp(); };
  if ($('#kLi')) $('#kLi').onclick = () => { if (!fecha()) return; desenhaCalc(); if (!K.f.itens.length) return toast('Some pelo menos um valor'); cupom('SOMA', corpoSoma('Sem salvar', K.f.itens), null, CUPOM.tipo() === 'nao', 'SOMA (não salva)'); };
  if ($('#kLa')) $('#kLa').onclick = () => { K.f.itens = []; K.t = ''; K.ed = -1; desenhaCalc(); };
}
/* ---------- despesa lançada durante o turno: entra sozinha no fechamento ---------- */
function dlgDesp() {
  const d = $('#dlg'), X = { id: uid(), valor: K && K.f.itens.length ? soma(K.f) : null, descricao: '', fotos: [] }; let vai = false; const veio = !!X.valor;
  const colhe = () => { X.valor = pBR($('#de_v').value); X.descricao = $('#de_d').value.trim(); };
  const des = () => { d.innerHTML = `<form method="dialog"><h3>🧾 Lançar despesa</h3><label class="f">Valor<input id="de_v" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${X.valor ? fN(X.valor) : ''}" style="font:700 30px var(--fd);text-align:right"></label><label class="f">O que foi?<input id="de_d" maxlength="120" value="${h(X.descricao)}" placeholder="ex.: água mineral"></label>${X.fotos.length ? `<div class="fotos">${X.fotos.map((f, k) => fig(f, `type="button" data-rf="${k}"`)).join('')}</div>` : ''}${botoesFoto('desp', X.fotos.length ? 'Mais uma foto' : 'Foto da nota')}<div id="de_m"></div><button class="btn orange larga" value="ok" id="de_ok" style="min-height:56px;margin-top:14px">Lançar despesa</button><button class="btn alt larga" type="button" id="de_x" style="margin-top:8px">Voltar</button></form>`;
    poeFotos(); ligaFotos('desp', d, async fs => { colhe(); await addFotos(X.fotos, fs); des(); }); $$('[data-rf]', d).forEach(b => b.onclick = () => { colhe(); X.fotos.splice(+b.dataset.rf, 1); des(); }); $('#de_x').onclick = () => d.close();
    $('form', d).onsubmit = async ev => { ev.preventDefault(); if (vai) return; colhe(); if (!(X.valor > 0)) { toast('Digite o valor'); $('#de_v').focus(); return; } vai = true; const b = $('#de_ok'); b.disabled = true; b.textContent = 'Lançando…';
      try { await sobe(X.fotos, 'PDV despesa', t => { b.textContent = t; }); DESP = (await api('pdvDespesa', { op: 'lancar', item: { ...X, fotos: X.fotos.map(limpaF) } })).desp; X.fotos.forEach(f => { if (f.k) op('blob', 'readwrite', s => s.delete(f.k)).catch(() => { }); }); d.close(); if (K && veio) { limpaAnd(); saiCalc(); } else if (!K && !D) telaInicio(); toast(`Despesa de ${fR(X.valor)} lançada. Entra sozinha no fechamento.`); }
      catch (e) { vai = false; b.disabled = false; b.textContent = 'Tentar de novo'; $('#de_m').innerHTML = `<div class="aviso bad">${h(e.off ? 'Sem internet: ainda não foi lançada.' : e.message)}</div>`; } }; };
  des(); d.showModal();
}
function despHtml() { return !FL('despCalc') || LOCAL || !DESP.length ? '' : `<div class="card"><h3>Despesas do turno</h3>${DESP.map(x => `<div class="li"><div class="grow"><b class="vv">${fR(x.valor)}</b> <span class="small">${h(x.descricao || 'despesa')}</span><div class="small muted">${x.em.slice(11, 16)}${x.fotos.length ? ' · 📷 com foto' : ' · sem foto da nota'}</div></div><button class="btn sm alt" data-dx="${h(x.id)}">Cancelar</button></div>`).join('')}</div>`; }
function ligaDesp() { $$('[data-dx]').forEach(b => b.onclick = async () => { if (!b.dataset.c1) { b.dataset.c1 = 1; b.textContent = 'Cancelar mesmo'; b.classList.add('danger'); return; } b.disabled = true; try { DESP = (await api('pdvDespesa', { op: 'cancelar', id: b.dataset.dx })).desp; toast('Despesa cancelada'); } catch (e) { toast(e.message); } if (!D && !NASOMA) telaInicio(); }); }
function juntaDesp() {
  if (!D || !DESP.length) return; const ini = D.data ? em(D.data + 'T' + (/^\d\d:\d\d/.test(D.abertura || '') ? D.abertura.slice(0, 5) : '00:00') + ':00') - 3600000 : 0; D.desp_ids = D.desp_ids || [];
  for (const x of DESP) { if (em(x.em) < ini || D.desp_ids.includes(x.id) || D.despesas.some(y => y.id === x.id)) continue; const sg = D.sangrias.map((s, i) => [s, i]).filter(([s, i]) => s.valor === x.valor && !D.despesas.some(y => y.sangria === i)); D.desp_ids.push(x.id); D.despesas.push({ id: x.id, fotos: x.fotos.map(f => ({ ...f })), valor: x.valor, descricao: x.descricao, sangria: sg.length === 1 ? sg[0][1] : null, data: D.data }); } salva();
}
/* ---------- anexar o PDF: guarda na hora, imprime igual ao arquivo (computador) e segue aqui ou no celular ---------- */
const COMPACTO = () => !FL('fitaIgual') && FL('papelCurto');
function anexaHtml(chegou) {
  if (LOCAL) return ''; const an = FL('anexar');
  if (CEL) return `<div class="card"><h3>${chegou ? 'Fechar outro turno' : 'Fechar meu caixa'}</h3><div class="g2x"><button class="btn orange" id="bNovo">📷 Foto<small>fotografar a fita</small></button>${an ? `<label class="btn">📄 PDF<small>anexar o arquivo</small><input type="file" accept="${ARQ.ACEITA}" multiple id="anx"></label>` : ''}</div></div>`;
  return `${an ? `<label class="solta" id="solta"><span class="ic" aria-hidden="true">📄</span><b>Anexar o PDF do fechamento</b><span>Clique ou arraste o arquivo. ${FL('autoImp') ? 'Ele é guardado e já sai na impressora.' : 'Ele é guardado na hora.'}</span><input type="file" accept="${ARQ.ACEITA}" multiple id="anx"></label>` : ''}<button class="btn alt larga" id="bNovo" style="margin-bottom:16px">📷 ${chegou ? 'Fechar outro turno sem o PDF' : 'Fechar sem o PDF (foto ou digitando)'}</button>`;
}
function ligaAnexa() { const a = $('#anx'), z = $('#solta'); if (a) a.onchange = () => { const f = [...a.files]; a.value = ''; if (f.length) anexa(f); }; if (z) { z.ondragover = e => { e.preventDefault(); z.classList.add('em'); }; z.ondragleave = () => z.classList.remove('em'); z.ondrop = e => { e.preventDefault(); z.classList.remove('em'); const f = [...e.dataTransfer.files]; if (f.length) anexa(f); }; } }
let ANX = null, ANEXANDO = false;
async function anexa(fs) {
  if (ANEXANDO) return; ANEXANDO = true; const d = $('#dlg'); if (d.open) d.close(); const diz = t => { const e = $('#axT'); if (e) e.textContent = t; }, segura = e => e.preventDefault(); d.innerHTML = '<div class="aviso info lendo" style="margin:0"><span id="axT">Abrindo o arquivo…</span></div>'; d.addEventListener('cancel', segura); d.showModal(); const fim = () => { ANEXANDO = false; d.removeEventListener('cancel', segura); if (d.open) d.close(); };
  try {
    const { itens, ruins } = await ARQ.expandir(fs); if (!itens.length) throw new Error(ruins.join(' · ') || 'Nenhum arquivo.'); const P = []; for (const f of itens) P.push(...(ehPdf({ mime: f.type }) ? await LEITOR.lerPdf(f, diz) : [await LEITOR.ler(f, diz)]).filter(p => p.pistas >= 2));
    if (!P.length) throw new Error('Não reconheci esse arquivo como "Fechamento turno" do B2Click. Confira se é o PDF certo.'); if (new Set(P.map(p => p.cab.cod).filter(Boolean)).size > 1) throw new Error('Tem mais de um turno aqui. Anexe um fechamento de cada vez.');
    const R = LEITOR.juntar(P), U = []; for (const [i, f] of itens.entries()) { diz(`Guardando${itens.length > 1 ? ` ${i + 1} de ${itens.length}` : ''}…`); const b = ehPdf({ mime: f.type }) ? f : await reduz(f), hx = [...new Uint8Array(await crypto.subtle.digest('SHA-1', await f.arrayBuffer()))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join(''); const j = await api('pdvArquivo', { nome: `PDV fechamento ${R.cab.data || ''} turno ${R.cab.cod || ''}`, mime: b.type, b64: await ARQ.b64(b) }); U.push({ asset: j.id, mime: b.type, nome: f.name || '', h: hx }); }
    const doc = { data: R.cab.data || '', cod: R.cab.cod || null, caixa: R.cab.caixa ?? null, turno: R.cab.turno ?? null, abertura: R.cab.abertura || '', fechamento: R.cab.fechamento || '', nomeFita: R.cab.nome || '', val: R.val, duvida: R.duvida, sangrias: R.sangrias.map(s => ({ hora: s.hora, valor: s.valor, ok: s.ok, visto: false })), opnf: R.opnf.map(o => ({ cod: o.cod, nome: o.nome, qtd: o.qtd, valor: o.valor, contei: null })), formas: R.formas.map(f => ({ cod: f.cod, nome: f.nome, qtd: f.qtd, total: f.total, ok: f.ok, nova: f.nova })), arquivos: U };
    let dono = '', j; for (; ;) { try { j = await api('pdvSubir', { doc, dono, de: DOBANHO ? 'banho' : CEL ? 'celular' : 'pdv' }); break; } catch (e) { if (e.cod === 'QUEM') { dono = await perguntaDono(e.lista || []); if (!dono) throw new Error('O fechamento não foi guardado: faltou dizer de quem é.'); } else if (e.cod === 'TURNO') { const t = await perguntaTurno(doc, e.message); if (!t) throw new Error('O fechamento não foi guardado: faltou o número do turno.'); Object.assign(doc, t); } else throw e; diz('Guardando…'); } }
    if (D) { salva(); await new Promise(r => setTimeout(r, 250)); } await atualiza(); await lerRasc(); fim(); const e = ENVIADOS.find(x => x.cod === j.cod && x.data === j.data); ANX = { ...j, id: e && e.id, meu: !!e, arqs: itens, imp: '', st: '' }; D = null; NASOMA = false; VENDO = null; telaAnexado(); moldura(); window.scrollTo(0, 0);
    if (!CEL && FL('autoImp') && FL('imprimir')) { if (j.repetido) { ANX.imp = 'Este arquivo já tinha sido guardado: não imprimi de novo.'; telaAnexado(); } else imprimeAnexo(); }
  } catch (e) { fim(); if (e.off) toast('Sem internet. O arquivo ainda não foi guardado: anexe de novo.'); else { d.innerHTML = `<h3>Não deu certo</h3><p>${h(e.message || 'Não consegui ler o arquivo.')}</p><form method="dialog"><button class="btn larga">Entendi</button></form>`; d.showModal(); } }
}
const pergunta = (html, pega) => new Promise(ok => { const d = $('#dlg'), antes = d.innerHTML; d.innerHTML = html; const sai = v => { d.innerHTML = antes; ok(v); }; $('#pgX').onclick = () => sai(null); $('#pgS').onclick = () => { const v = pega(); if (v) sai(v); }; });
const perguntaDono = L => pergunta(`<h3>De quem é este fechamento?</h3><p>Não reconheci o nome que está na fita.</p><label class="f">Operador<select id="pgD"><option value="">Escolher</option>${L.map(o => `<option value="${h(o.codigo)}" ${String(o.codigo) === String(PESSOA.codigo) ? 'selected' : ''}>${h(o.nome)}</option>`).join('')}</select></label><div class="row"><button class="btn grow" id="pgS">Continuar</button><button class="btn alt" id="pgX">Cancelar</button></div>`, () => $('#pgD').value || (toast('Escolha o operador'), ''));
const perguntaTurno = (doc, msg) => pergunta(`<h3>Complete olhando no papel</h3><p>${h(msg)}</p><label class="f">Número do turno<input id="pgC" inputmode="numeric" value="${h(doc.cod || '')}"></label><label class="f">Data de abertura<input type="date" id="pgA" value="${h(doc.data || '')}"></label><div class="row"><button class="btn grow" id="pgS">Continuar</button><button class="btn alt" id="pgX">Cancelar</button></div>`, () => { const cod = parseInt($('#pgC').value, 10), data = $('#pgA').value; return cod && data ? { cod, data } : (toast('Preencha o número e a data'), null); });
async function imprimeAnexo(troca) {
  const A = ANX; if (!A || A.st === 'vai') return; ligaRede(); CUPOM.meuPc = PC; const mostra = () => { if (ANX === A && !D && !NASOMA && $('#axImp')) telaAnexado(); };
  const cel = FL('contCel') && FL('qrCel') && !A.jaQr && !CEL; try { if (troca || !await CUPOM.pronta()) if (!await CUPOM.escolhe($('#dlg'), h, { nao: true })) { A.imp = 'Não imprimi: nenhuma impressora escolhida.'; A.st = 'ruim'; return mostra(); }
    A.st = 'vai'; A.imp = 'Imprimindo…'; mostra(); let onde = ''; const itens = [...A.arqs]; if (cel) itens.push(await qrPapel(A)); onde = await CUPOM.arquivo(itens, COMPACTO()); if (onde && cel) A.jaQr = true; A.st = onde ? 'ok' : ''; A.imp = onde ? `Impresso em ${onde}${cel ? ', com o QR code do celular' : ''}` : 'Não imprimi (você escolheu "Não imprimir").'; } catch (e) { A.st = 'ruim'; A.imp = 'Não imprimiu: ' + (e.message || 'erro'); } mostra();
}
/** Imprime de novo o fechamento já anexado, igual ao arquivo guardado */
const arqsDe = e => { const A = (e.arquivos || []).filter(f => f.asset); return A.length ? A : (e.fotos || []).filter(f => (f.asset || f.k) && !f.ass); };
const btImp = e => FL('imprimir') && arqsDe(e).length ? `<button class="btn sm alt" data-rei="${h(e.id)}">🖨 Imprimir o fechamento</button>` : '';
function ligaReimp(L) { $$('[data-rei]').forEach(b => b.onclick = async () => { const e = L.find(x => x.id === b.dataset.rei); if (!e || b.disabled) return; b.disabled = true; const T = b.textContent; b.textContent = 'Imprimindo…';
  try { const F = []; for (const f of arqsDe(e)) F.push(new File([await (await fetch(await urlDe(f))).blob()], f.nome || 'fechamento', { type: f.mime || 'application/pdf' })); ligaRede(); CUPOM.meuPc = PC; if (CUPOM.tipo() === 'nao' || !await CUPOM.pronta()) if (!await CUPOM.escolhe($('#dlg'), h, { nao: true })) return; const onde = await CUPOM.arquivo(F, COMPACTO()); toast(onde ? 'Impresso em ' + onde : 'Sem imprimir'); } catch (x) { toast('Não imprimiu: ' + (x.message || 'erro')); } finally { b.disabled = false; b.textContent = T; } }); }
function telaAnexado() {
  const A = ANX, e = A.meu ? ENVIADOS.find(x => x.id === A.id) : null, abre = e && e.aberto && ['RECEBIDO', 'DEVOLVIDO'].includes(e.status);
  $('#tela').innerHTML = `<div class="card anxd"><span class="okz" aria-hidden="true">✅</span><h2>Fechamento guardado</h2><p>${A.meu ? '' : h(nomeB(A.dono)) + ' · '}Turno ${h(A.cod)} · ${dBR(A.data)}</p><div id="axImp" class="small ${A.st === 'ruim' ? 'neg' : A.st === 'ok' ? 'pos' : 'muted'}" role="status">${A.imp ? '🖨 ' + h(A.imp) : ''}</div>
   ${abre ? `<button class="btn orange larga" id="axC" style="min-height:62px;font-size:20px;margin-top:14px">${CEL ? 'Continuar o fechamento' : 'Continuar aqui no computador'}</button>${!CEL && FL('contCel') ? '<button class="btn larga" id="axM" style="min-height:56px;margin-top:10px">📱 Continuar no celular</button>' : ''}` : A.meu ? '<p class="muted">Este turno já foi enviado ao gerente. O arquivo ficou junto dele.</p>' : `<p class="muted">Ele aparece só no app de ${h(nomeB(A.dono))}, para conferir e enviar.</p>`}
   <div class="row" style="margin-top:12px">${FL('imprimir') ? `<button class="btn alt sm grow" id="axI">🖨 ${A.st === 'ok' ? 'Imprimir de novo' : 'Imprimir'}</button><button class="btn alt sm" id="axT2">Trocar impressora</button>` : ''}<button class="btn alt sm" id="axX">Início</button></div></div>`;
  if ($('#axC')) $('#axC').onclick = () => { const r = RASC.find(x => x.corrige === A.id); ANX = null; if (r) { D = r; PARTES = []; pinta(); } else corrigir(e); window.scrollTo(0, 0); }; if ($('#axM')) $('#axM').onclick = () => { const r = RASC.find(x => x.corrige === A.id); if (r) { D = r; pinta(); proCelular(); } else mostraCel(A.cod); };
  if ($('#axI')) $('#axI').onclick = () => imprimeAnexo(CUPOM.tipo() === 'nao'); if ($('#axT2')) $('#axT2').onclick = () => imprimeAnexo(true); $('#axX').onclick = () => { ANX = null; telaInicio(); moldura(); };
}
/* ---------- continuar no celular: o que já foi conferido vai para o servidor ---------- */
const podeCel = () => !CEL && !!D && !!D.corrige && D.status === 'RECEBIDO' && FL('contCel');
async function proCelular(b) {
  if (!podeCel() || ENVIANDO) return; ENVIANDO = true; const cod = D.cod, T = b && b.textContent, d0 = D; if (b) { b.disabled = true; b.textContent = 'Guardando…'; }
  try { await sobe(todasFotos(D), `PDV ${D.data} turno ${D.cod}`, t => { if (b) b.textContent = t; }); const L = limpaF, g = {}; for (const k of ['cod', 'data', 'caixa', 'turno', 'val', 'lido', 'duvida', 'sangrias', 'opnf', 'passo', 'viu', 'obs', 'supOk', 'turnoOk', 'faltaMesmo', 'cofOk', 'pre_ids', 'desp_ids', 'manual']) if (D[k] !== undefined) g[k] = D[k];
    g.formas = D.formas.map(({ img, ...f }) => ({ ...f, ...(f.fotos ? { fotos: f.fotos.map(L) } : {}) })); g.fotos = D.fotos.map(L); g.assinada = (D.assinada || []).map(L); g.despesas = D.despesas.map(x => ({ ...x, fotos: x.fotos.map(L) })); g.cheques = (D.cheques || []).map(x => ({ ...x, fotos: x.fotos.map(L) })); g.ajustes = D.ajustes.map(x => ({ ...x, fotos: x.fotos.map(L), audio: x.audio ? L(x.audio) : null }));
    await api('pdvGuarda', { id: D.corrige, rasc: g }); await apagaRasc(d0); D = null; await atualiza(); await lerRasc(); telaInicio(); moldura(); window.scrollTo(0, 0); mostraCel(cod);
  } catch (e) { toast(e.message || 'Não consegui guardar. Tente de novo.'); if (b) { b.disabled = false; b.textContent = T; } } ENVIANDO = false;
}
const QR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" role="img" aria-label="Código QR do app PDV Fechamento"><path fill="#fff" d="M0 0h37v37h-37z"/><path class="qrline" stroke="#16202c" d="M2 2.5h7m5 0h1m3 0h1m1 0h3m2 0h2m1 0h7m-33 1h1m5 0h1m2 0h2m4 0h2m1 0h1m2 0h1m4 0h1m5 0h1m-33 1h1m1 0h3m1 0h1m1 0h1m1 0h1m3 0h2m2 0h6m2 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m1 0h2m8 0h2m2 0h3m1 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h5m1 0h1m3 0h2m2 0h1m1 0h3m1 0h1m-33 1h1m5 0h1m1 0h1m2 0h1m1 0h2m2 0h1m2 0h3m3 0h1m5 0h1m-33 1h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7m-25 1h1m1 0h2m2 0h1m1 0h1m2 0h4m1 0h1m-25 1h1m1 0h5m2 0h1m1 0h1m1 0h1m3 0h1m1 0h1m2 0h1m1 0h1m1 0h5m-31 1h1m1 0h1m1 0h2m1 0h1m2 0h4m2 0h4m3 0h1m2 0h2m1 0h2m1 0h1m-33 1h3m1 0h4m5 0h3m1 0h1m2 0h2m3 0h2m1 0h1m1 0h2m-29 1h3m1 0h2m4 0h1m2 0h3m2 0h1m2 0h1m1 0h1m1 0h4m-31 1h1m1 0h4m2 0h1m2 0h1m1 0h1m1 0h1m5 0h4m1 0h3m1 0h1m-30 1h4m2 0h1m3 0h1m2 0h1m1 0h3m1 0h1m1 0h1m1 0h2m3 0h3m-31 1h1m1 0h4m3 0h6m1 0h1m2 0h2m2 0h2m2 0h1m1 0h1m-29 1h3m3 0h2m1 0h2m1 0h1m3 0h8m2 0h2m-28 1h2m1 0h2m1 0h1m1 0h1m3 0h1m1 0h1m4 0h1m1 0h2m1 0h2m3 0h1m-30 1h2m9 0h1m4 0h5m2 0h2m1 0h2m1 0h1m-32 1h1m2 0h1m1 0h1m2 0h1m1 0h2m1 0h2m2 0h1m2 0h1m3 0h1m1 0h2m1 0h2m-32 1h4m1 0h1m2 0h2m2 0h3m5 0h4m3 0h4m1 0h1m-33 1h1m3 0h1m1 0h1m3 0h1m2 0h1m1 0h1m2 0h1m1 0h1m2 0h3m1 0h3m1 0h1m-32 1h3m1 0h2m1 0h1m3 0h1m3 0h2m2 0h3m1 0h1m2 0h1m5 0h1m-33 1h1m3 0h1m1 0h1m1 0h5m17 0h2m-32 1h1m1 0h2m1 0h1m2 0h1m2 0h2m1 0h1m1 0h1m1 0h1m1 0h3m2 0h1m2 0h3m-31 1h1m4 0h2m2 0h2m1 0h3m2 0h1m4 0h7m2 0h1m-24 1h1m1 0h5m1 0h5m3 0h1m3 0h1m1 0h1m1 0h1m-33 1h7m6 0h1m1 0h3m2 0h1m1 0h3m1 0h1m1 0h1m1 0h2m-32 1h1m5 0h1m1 0h1m2 0h1m1 0h1m1 0h4m2 0h4m3 0h5m-33 1h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1m1 0h3m5 0h1m1 0h6m1 0h2m-33 1h1m1 0h3m1 0h1m1 0h1m1 0h2m1 0h1m1 0h1m1 0h6m1 0h2m2 0h1m1 0h3m-33 1h1m1 0h3m1 0h1m1 0h2m1 0h1m2 0h3m1 0h1m5 0h4m1 0h2m-31 1h1m5 0h1m4 0h1m1 0h1m1 0h1m2 0h1m2 0h2m2 0h2m1 0h3m-31 1h7m1 0h2m2 0h6m4 0h1m1 0h4m3 0h1"/></svg>';
/** Papel com o QR code, sai logo depois do fechamento. O código só abre o app: não leva nome, valor nem login */
async function qrPapel(A) {
  const W = 1152, c = document.createElement('canvas'), x = c.getContext('2d'), im = new Image(); c.width = W; c.height = 1222;   /* mais comprido que largo, senão sai de lado */ im.src = 'data:image/svg+xml,' + encodeURIComponent(QR.replace('<svg', '<svg width="720" height="720"')); await im.decode();
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.textAlign = 'center'; const t = (s, y, n) => { x.font = `700 ${n}px Arial, sans-serif`; x.fillText(s, W / 2, y, W - 60); }; t('CONTINUE NO CELULAR', 90, 80); t(`Turno ${A.cod} · ${dBR(A.data)}`, 160, 54); x.imageSmoothingEnabled = false; x.drawImage(im, (W - 720) / 2, 180, 720, 720); t('Aponte a câmera, entre com o seu código', 960, 50); t('e toque em SIM para continuar.', 1025, 50);
  return { qr: c };
}
function mostraCel(cod) { const d = $('#dlg'); if (d.open) d.close(); d.innerHTML = `<h3>Continue no celular</h3><div class="qrc">${QR}<ol><li>Aponte a câmera do celular para o código, ou abra o app <b>PDV Fechamento</b>.</li><li>Entre com o seu código, se pedir.</li><li>Quando perguntar <b>"Continuar o fechamento do turno ${h(cod)}?"</b>, toque em <b>Sim</b>.</li></ol></div><p class="small muted">Tudo o que você já conferiu aqui está guardado.</p><form method="dialog"><button class="btn larga">Entendi</button></form>`; d.showModal(); }
/* ---------- cofre: sangria para o cofre e suprimento do cofre, na hora em que o dinheiro anda ---------- */
const COFT = { SG: ['⬇', 'Sangria para o cofre', 'sangria'], SP: ['⬆', 'Suprimento do cofre', 'suprimento'] };
function cofreHtml() {
  if (!FL('cofre') || LOCAL) return ''; const L = COFL.filter(x => agoraSrv() - COFRE.quando(x) < 20 * 3600000).reverse();
  return `<div class="card cofre"><h3>Cofre</h3><div class="g2x"><button class="btn sg" data-cof="SG">⬇ Sangria<small>levei para o cofre</small></button><button class="btn sp" data-cof="SP">⬆ Suprimento<small>recebi do cofre</small></button></div>
   ${L.length ? L.map(x => `<div class="li"><div class="grow"><b class="vv">${fR(x.valor)}</b> <span class="small">${COFT[x.tipo][2]} · ${x.em.slice(11, 16)}</span><div class="small muted">${x.status === 'PENDENTE' ? 'aguardando o gerente conferir' : x.valor_conferido != null ? `<b class="neg">gerente contou ${fR(x.valor_conferido)}</b>` : '✓ conferido pelo gerente'}${x.obs ? ' · ' + h(x.obs) : ''}</div></div>${x.status === 'PENDENTE' ? `<button class="btn sm alt" data-cx="${h(x.id)}">Cancelar</button>` : ''}</div>`).join('') : '<p class="small muted" style="margin:10px 0 0">Lance na hora. No fechamento, o app já confere com a fita.</p>'}</div>`;
}
function ligaCofre() {
  $$('[data-cof]').forEach(b => b.onclick = () => dlgCofre(b.dataset.cof));
  $$('[data-cx]').forEach(b => b.onclick = async () => { if (!b.dataset.c1) { b.dataset.c1 = 1; b.textContent = 'Cancelar mesmo'; b.classList.add('danger'); return; } b.disabled = true; try { COFL = (await api('pdvCofre', { op: 'cancelar', id: b.dataset.cx })).cofre; toast('Lançamento cancelado'); } catch (e) { toast(e.off ? 'Sem internet. Tente de novo.' : e.message); } if (!D && !NASOMA) telaInicio(); });
}
function dlgCofre(tipo) {
  const T = COFT[tipo], d = $('#dlg'), id = hoje() + '-' + uid(); let vai = false, dup = false;
  d.innerHTML = `<form method="dialog"><h3>${T[0]} ${T[1]}</h3><label class="f">Valor<input id="c_v" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="0,00" style="font:700 30px var(--fd);text-align:right"></label><label class="f">Observação (se precisar)<input id="c_o" maxlength="200" autocomplete="off"></label><div id="c_m"></div><button class="btn ${tipo === 'SG' ? 'sg' : 'sp'} larga" value="ok" id="c_ok" style="min-height:58px">Digite o valor</button><button class="btn alt larga" type="button" id="c_x" style="margin-top:8px">Voltar</button></form>`; d.showModal();
  const v = () => pBR($('#c_v').value), rot = () => { const x = v(); $('#c_ok').innerHTML = x > 0 ? `Lançar ${T[2]} de ${fR(x)}` : 'Digite o valor'; };
  $('#c_v').oninput = () => { dup = false; $('#c_m').innerHTML = ''; rot(); }; $('#c_x').onclick = () => d.close(); setTimeout(() => $('#c_v') && $('#c_v').focus(), 60);
  $('form', d).onsubmit = async ev => { ev.preventDefault(); if (vai) return; const x = v(); if (!(x > 0)) { toast('Digite o valor'); $('#c_v').focus(); return; }
    const ig = COFL.find(y => y.tipo === tipo && Math.abs(y.valor - x) < 0.005 && agoraSrv() - COFRE.quando(y) < 10 * 60000); if (ig && !dup) { dup = true; $('#c_m').innerHTML = `<div class="aviso">Você já lançou ${T[2]} de ${fR(x)} às ${ig.em.slice(11, 16)}. É outra?</div>`; $('#c_ok').textContent = 'Sim, lançar outra'; return; }
    vai = true; $('#c_ok').disabled = true; $('#c_ok').textContent = 'Lançando…';
    try { COFL = (await api('pdvCofre', { op: 'lancar', id, tipo, valor: x, obs: $('#c_o').value.trim() })).cofre; d.close(); toast(`${T[2][0].toUpperCase() + T[2].slice(1)} de ${fR(x)} lançada no cofre`.replace(/^(Suprimento.*) lançada no/, '$1 lançado do')); if (!D && !NASOMA) telaInicio(); }
    catch (e) { vai = false; $('#c_ok').disabled = false; $('#c_ok').textContent = 'Tentar de novo'; $('#c_m').innerHTML = `<div class="aviso bad">${h(e.off ? 'Sem internet: ainda não foi lançado. Toque em Tentar de novo.' : e.message)}</div>`; } };
}
/* no fechamento: marca sozinho a sangria e o suprimento que batem com o que foi lançado no cofre */
let CON = null;
function cruzaCofre() {
  CON = null; if (!FL('cofre') || !D || !COFL.length || !D.data) return; CON = COFRE.concilia(D, COFL); D.cofOk = D.cofOk || {};
  for (const i in CON.pares) { const k = CON.pares[i] + '|' + i; if (!D.cofOk[k] && D.sangrias[i]) { D.cofOk[k] = 1; D.sangrias[i].visto = true; } }
  if (CON.sp.ok && !D.cofOk.sp) { D.cofOk.sp = 1; D.supOk = true; } salva();
}
const cofFalta = () => CON ? CON.falta.filter(x => !D.ajustes.some(a => a.cofre === x.id || (a.tipo === 'SANGRIA_FALTOU' && Math.abs((a.valor || 0) - COFRE.valor(x)) < 0.005))) : [];
function cofreAviso() {
  if (!CON) return ''; const n = Object.keys(CON.pares).length, F = cofFalta();
  return `${n ? `<div class="aviso ok">✓ ${n} sangria${n > 1 ? 's' : ''} ${n > 1 ? 'batem' : 'bate'} com o que você lançou no cofre. Já marquei.</div>` : ''}${F.map(x => `<div class="aviso bad">Você lançou ${fR(COFRE.valor(x))} para o cofre às ${x.em.slice(11, 16)}, mas não está na fita.<br><button class="btn sm" data-cofa="${h(x.id)}" style="margin-top:8px">Pedir ajuste de ${fR(COFRE.valor(x))}</button></div>`).join('')}`;
}
/* ---------- meta e vendas (a mesma conta do Parciais; cada um só vê a própria) ---------- */
const uni = (v, un) => un === 'L' ? (v || 0).toLocaleString('pt-BR', { maximumFractionDigits: v < 100 ? 1 : 0 }) + ' L' : fR(v || 0);
const pct = x => x.m > 0 ? Math.floor(x.v / x.m * 100 + 1e-6) : null, corM = p => p == null ? '' : p >= 100 ? 'ok' : p >= 90 ? 'meio' : 'baixo';
const linM = (n, x, un) => { const p = pct(x); return `<div class="mt ${corM(p)}"><div class="mt1"><span>${h(n)}</span><b>${p == null ? '' : p >= 100 ? '🏆 ' + p + '%' : p + '%'}</b></div><div class="mtb"><i style="width:${Math.min(100, p || 0)}%"></i></div><div class="mt2"><span>${uni(x.v, un)}</span><span>${x.m > 0 ? 'meta ' + uni(x.m, un) : 'sem meta'}</span></div></div>`; };
const quadroM = (t, x, sub) => `<div class="mq"><h4>${t}<small>${sub}</small></h4>${linM('Combustíveis', x.comb, 'L')}${linM('Produtos', x.mix, 'R$')}${x.itens.some(i => i.g !== 'comb') ? `<details><summary>Ver por produto</summary>${x.itens.map(i => linM(i.nome, i, i.un)).join('')}</details>` : ''}</div>`;
function metaHtml() {
  const m = META; if (!m) return ''; const P = m.parciais || [], R = m.rank || {}, u = P[P.length - 1], ro = q => ['comb', 'mix'].map(k => R[q] && R[q][k] ? `${R[q][k].p}º de ${R[q][k].de} em ${k === 'comb' ? 'combustíveis' : 'produtos'}` : '').filter(Boolean).join(' · ');
  const tem = (m.dia && (m.dia.comb.m || m.dia.mix.m || m.dia.comb.v || m.dia.mix.v)) || (m.mes && (m.mes.comb.m || m.mes.mix.m || m.mes.comb.v || m.mes.mix.v)), pst = m.posto && (m.posto.mes.comb.m || m.posto.mes.mix.m);
  if (!tem && !pst) return ''; const po = (t, x, sub) => x ? `<div class="mq"><h4>${t}<small>${sub}</small></h4>${linM('Combustíveis', x.comb, 'L')}${linM('Produtos', x.mix, 'R$')}</div>` : '';
  return `<div class="card metas" id="metas"><h3>Minha meta</h3>${tem ? `<div class="mqs">${m.dia ? quadroM('Hoje', m.dia, m.dia.trab === false ? 'folga na escala' : u ? 'até ' + h(u.h) : 'ainda sem parcial') : ''}${m.mes ? quadroM('Mês', m.mes, 'até ' + dBR(m.mes.ate).slice(0, 5)) : ''}</div>
   ${P.length ? `<div class="mpar"><b>Parciais de hoje</b>${P.map(p => `<span><b>${h(p.h)}</b> ${uni(p.comb, 'L')} · ${uni(p.mix, 'R$')}</span>`).join('')}</div>` : ''}${ro('mes') || ro('dia') ? `<p class="small" style="margin:10px 0 0">${ro('dia') ? `🏅 Hoje: ${ro('dia')}<br>` : ''}${ro('mes') ? `🏅 No mês: ${ro('mes')}` : ''}</p>` : ''}` : '<p class="muted" style="margin:0">Sua meta ainda não foi cadastrada no Parciais.</p>'}
   ${pst ? `<details class="mposto"><summary>Meta do posto</summary><div class="mqs">${po('Hoje', m.posto.dia, 'até ' + h(m.posto.h))}${po('Mês', m.posto.mes, 'posto inteiro')}</div></details>` : ''}</div>`;
}
async function vaiMeta(silencio) { if (!['metaDia', 'metaMes', 'metaPosto', 'parciais', 'rank'].some(FL)) { META = null; return; } try { META = await api('pdvMeta'); } catch (e) { return; } const b = $('#lugarMeta'); if (b) { const ab = $$('details', b).map(d => d.open); b.innerHTML = metaHtml(); $$('details', b).forEach((d, i) => { d.open = !!ab[i]; }); } if (FL('fogPdv') && !DOBANHO && !silencio && window.FOGUETE && !D && !document.hidden) FOGUETE.sobe(FOGUETE.novas(META, 'pdv')); }
/* ---------- recados do gerente ---------- */
const recHtml = x => `<div class="recado" data-rec="${h(x.id)}"><b>${x.visto ? '' : '<span class="pill warn">novo</span> '}Recado de ${h((x.por || 'Gerente').split(' ').slice(0, 2).join(' ').toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()))}</b> <span class="small muted">${dBR(String(x.criado_em).slice(0, 10)).slice(0, 5)}</span>${x.texto ? `<div class="rtx">${h(x.texto)}</div>` : ''}${(x.arquivos || []).map(f => /^image/.test(f.mime) ? `<img class="gr" data-f="${h(JSON.stringify({ asset: f.asset }))}" alt="Foto do recado">` : /^audio/.test(f.mime) ? `<audio controls controlsList="nodownload" data-f="${h(JSON.stringify(f))}"></audio>` : /^video/.test(f.mime) ? `<button class="btn alt larga" data-vid="${h(JSON.stringify(f))}">▶ Ver o vídeo</button>` : `<button class="btn alt sm" data-pdf="${h(JSON.stringify(f))}">📄 ${h(f.nome || 'Abrir PDF')}</button>`).join('')}${x.vendas ? '<div class="small muted">Veja abaixo como estão as suas vendas e a sua meta.</div>' : ''}</div>`;
function ligaRecados(raiz) { $$('[data-vid]', raiz).forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Carregando o vídeo…'; try { const u = await urlDe(JSON.parse(b.dataset.vid)); const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.setAttribute('controlsList', 'nodownload'); v.src = u; v.className = 'gr'; b.replaceWith(v); v.play().catch(() => { }); } catch (e) { b.disabled = false; b.textContent = 'Não abriu. Tentar de novo'; } }); }
const viuRecados = L => L.filter(x => !x.visto).forEach(x => { x.visto = true; api('pdvVisto', { id: x.id }).catch(() => { x.visto = false; }); });
/* depois de enviar: os recados que o gerente deixou */
function telaRecados(sf) {
  const L = RECS.filter(x => !x.visto); VENDO = {}; $('#tela').innerHTML = `<div class="rosto"><span class="e">${cara(sf)}</span><div class="q">Enviado!</div></div><h2 style="margin-top:14px">Recado para você</h2>${L.map(recHtml).join('')}<div id="lugarMeta">${L.some(x => x.vendas) ? metaHtml() : ''}</div><button class="btn larga" id="rcOk" style="margin:14px 0">Entendi</button>`;
  ligaRecados($('#tela')); poeFotos(); if (L.some(x => x.vendas)) vaiMeta(); $('#rcOk').onclick = () => { viuRecados(L); VENDO = null; telaInicio(); moldura(); window.scrollTo(0, 0); };
}

/* passou o tempo: apaga da memória os valores, mesmo sem internet */
function limpaVencidos() { ENVIADOS = ENVIADOS.map(e => e.status === 'ENVIADO' && e.aberto && em(e.ver_ate) <= agoraSrv() ? { id: e.id, data: e.data, cod: e.cod, status: e.status, val: { sf: e.val.sf }, mensagem: e.mensagem, enviado_em: e.enviado_em, ver_ate: e.ver_ate, ajuste_ate: e.ajuste_ate, aberto: false } : e); }
function corrigir(e0) { if (!e0 || !e0.aberto) return; let e = JSON.parse(JSON.stringify(e0)); e.assinada = (e.fotos || []).filter(f => f.ass); e.fotos = (e.fotos || []).filter(f => !f.ass); if (e.rasc) { const g = e.rasc; delete e.rasc; e = { ...e, ...g, guardado: true }; } const nv = e.status === 'RECEBIDO'; D = Object.assign(novo(), e, { dono: PESSOA.codigo, passo: e.guardado ? e.passo : nv ? 0 : 1, viu: e.guardado ? e.viu : nv ? 0 : 4, corrige: e.id, id: e.id, lido: e.lido || {}, duvida: e.duvida || [] }); D.despesas.forEach(x => { if (x.valor_de && x.valor_de !== 'digitado') x.valor = null; }); for (const c of D.cheques || []) if (c.forma) { const f = D.formas.find(x => x.nome === c.forma); if (f) f.fotos = c.fotos; } if (nv && !e.guardado) D.formas.forEach(certa); PARTES = []; VENDO = null; salva(); /* a fita foi lida inteira: já abre nas formas de pagamento */ if (nv && !e.guardado && passoOk(0) && D.formas.length && situ(D) !== 'bad') ir(1); else if (e.guardado) ir(D.passo); else pinta(); }
let VENDO = null, tkV = null;
function telaVer(e) {
  VENDO = e; const v = e.val, resta = () => em(e.ver_ate) - agoraSrv();
  $('#tela').innerHTML = `<div class="aviso info">Você vê este fechamento por mais <b id="vT"></b>. Depois ficam só o resultado, a validação e a mensagem do gerente.</div><div class="rosto"><span class="e">${cara(v.sf)}</span><div class="q ${v.sf < 0 ? 'falta' : 'sobra'}">${v.sf === 0 ? 'Fechou certinho' : quanto(v.sf) + ' ' + fR(v.sf)}</div></div>
   <div class="card" style="margin-top:12px"><h3>Turno ${h(e.cod)} · ${dBR(e.data)}</h3><table class="conta">${vis().filter(([k]) => k !== 'sf').map(([k, n]) => [n, v[k]]).map(([a, b]) => `<tr><td>${a}</td><td>${fN(b)}</td></tr>`).join('')}</table></div>
   <div class="card"><h3>Formas de pagamento</h3><table class="conta">${(e.formas || []).map(f => { const x = estado({ ...f, itens: f.itens || [] }); return `<tr><td>${h(nf(f))}<div class="small ${x.c === 'ok' ? 'pos' : x.c === 'bad' ? 'neg' : 'muted'}">${x.c ? h(x.t) : ''}</div></td><td>${fN(f.total)}</td></tr>`; }).join('')}</table></div>
   <div class="row" style="margin-bottom:14px"><button class="btn alt grow" id="vX">Voltar</button>${e.status === 'ENVIADO' ? '<button class="btn grow" id="vC">Corrigir</button>' : ''}</div>`; window.scrollTo(0, 0);
  const sai = () => { clearInterval(tkV); VENDO = null; limpaVencidos(); telaInicio(); moldura(); }; $('#vX').onclick = sai; if ($('#vC')) $('#vC').onclick = () => { clearInterval(tkV); corrigir(e); };
  const pinga = () => { const r = resta(); if (r <= 0) { if ($('#vT')) { toast('O tempo para ver terminou'); sai(); } else clearInterval(tkV); return; } const t = $('#vT'); if (t) t.textContent = `${Math.floor(r / 60000)}:${pad(Math.floor(r / 1000) % 60)}`; else clearInterval(tkV); }; clearInterval(tkV); pinga(); tkV = setInterval(pinga, 1000);
}

/* ---------- 1. fita ---------- */
let LENDO = '', PARTES = [];
function pFita() {
  const f = faltaCampo(), v = D.val, ch = (D.arquivos || []).length, leu = D.fotos.length > 0 || D.manual || ch > 0, st = situ(D), fecha = st === 'ok', tr = turnoRuim(D);
  $('#tela').innerHTML = `<h2>Fotografe a fita do fechamento</h2><p class="lead">Do "Fechamento turno" até a assinatura. Se for comprida, tire 2 ou 3 fotos seguidas, de perto, com boa luz e a fita esticada. Se tiver o PDF do B2Click, é só anexar.</p>
   ${ch ? `<div class="aviso ok">O arquivo do fechamento já chegou do computador (${ch}). Não precisa fotografar.</div>` : ''}
   <div class="card">${D.fotos.length ? `<div class="fotos">${D.fotos.map((x, i) => fig(x, `data-tf="${i}"`)).join('')}</div>` : ''}
   ${LENDO ? `<div class="aviso info lendo" id="lendo"><span>${h(LENDO)}</span></div>` : botoesFoto('fita', D.fotos.length ? 'Mais uma foto' : 'Fotografar a fita')}
   ${!leu && !LENDO ? '<button class="btn alt sm" id="bMao" style="margin-top:10px">Digitar sem foto</button>' : ''}</div>
   ${leu && !LENDO ? `${f.length ? `<div class="aviso bad">Não consegui ler: ${h(f.join(', '))}. Olhe na fita e digite.</div>` : fecha ? '<div class="aviso ok">A conta da fita fecha. Só confira se os números estão iguais ao papel.</div>' : st === 'bad' ? '<div class="aviso bad">A conta não fecha: algum valor abaixo pode estar diferente da fita. Confira um por um.</div>' : '<div class="aviso info">Confira se estes números estão iguais ao papel.</div>'}
   <div class="card"><h3>Turno</h3>${tr ? `<div class="aviso bad" id="tOk" style="margin:0 0 10px">⚠️ ${h(tr)}${String(D.cod).length > 2 ? '<br><button class="btn sm alt" id="bTok" style="margin-top:8px">O número está certo</button>' : ''}</div>` : ''}<div class="g2"><label class="f ${D.cod && !tr ? '' : 'falta'}">Número do turno<input data-c="cod" inputmode="numeric" value="${h(D.cod ?? '')}" placeholder="ex.: 5185"></label><label class="f ${D.data ? '' : 'falta'}">Data de abertura<input type="date" data-c="data" value="${h(D.data)}"></label>
     <label class="f">Caixa<input data-c="caixa" inputmode="numeric" value="${h(D.caixa ?? '')}"></label><label class="f">Turno<input data-c="turno" inputmode="numeric" value="${h(D.turno ?? '')}"></label></div></div>
   <div class="card"><h3>Movimento em dinheiro</h3><div class="g2">${vis().map(([k, n]) => `<label class="f ${v[k] == null ? 'falta' : D.duvida.includes(k) && !fecha ? 'duv' : ''}">${n}<input data-v="${k}" inputmode="${k === 'sf' ? 'text' : 'decimal'}" value="${v[k] == null ? '' : fN(v[k])}"></label>`).join('')}</div>
   <p class="small muted" style="margin:0">Falta vai com sinal de menos, assim: −12,50.</p></div>` : ''}`;
  if ($('#bMao')) $('#bMao').onclick = () => { D.manual = true; D.data = D.data || hoje(); salva(); pinta(); };
  ligaFotos('fita', $('#tela'), lerFita);
  $$('[data-tf]').forEach(b => b.onclick = () => { D.fotos.splice(+b.dataset.tf, 1); salva(); pinta(); });
  if ($('#bTok')) $('#bTok').onclick = () => { D.turnoOk = D.cod; salva(); pinta(); };
  $$('[data-c]').forEach(i => i.onchange = () => { const k = i.dataset.c; D[k] = k === 'data' ? i.value : parseInt(i.value, 10) || null; salva(); pinta(); });
  $$('[data-v]').forEach(i => i.onchange = () => { const k = i.dataset.v; D.val[k] = pBR(i.value.replace(/[−–]/g, '-')); D.duvida = D.duvida.filter(x => x !== k); if (k === 'dinheiro') { const f0 = D.formas.find(x => x.nome === 'DINHEIRO'); if (f0 && D.val[k] != null) f0.total = D.val[k]; } salva(); pinta(); });
}
async function lerFita(fs) {
  const alvo = D; const diz = t => { LENDO = t; const e = $('#lendo span'); if (e) e.textContent = t; };
  LENDO = 'Abrindo a foto…'; pinta(); let ruim = 0; if (!alvo.fotos.length) PARTES = [];
  for (const [i, f] of fs.entries()) { const pre = fs.length > 1 ? `Arquivo ${i + 1} de ${fs.length}: ` : ''; await addFotos(alvo.fotos, [f]); if (D === alvo) { pinta(); }
    try { const L = ehPdf({ mime: f.type }) ? await LEITOR.lerPdf(f, t => diz(pre + t)) : [await LEITOR.ler(f, t => diz(pre + t))], b = L.filter(p => p.pistas >= 2); if (!b.length) ruim++; else PARTES.push(...b); } catch (e) { console.error(e); ruim++; } }
  LENDO = ''; aplica(alvo, LEITOR.juntar(PARTES)); if (D === alvo) { salva(); pinta(); }
  if (ruim) toast(ruim === fs.length ? 'Não consegui ler a foto. Tire outra mais de perto ou digite os valores.' : `${ruim} foto(s) não deram para ler. Tire de novo só essa parte.`);
}
function aplica(d, R) {
  for (const k of ['cod', 'data', 'caixa', 'turno', 'abertura', 'fechamento']) if ((d[k] == null || d[k] === '') && R.cab[k]) d[k] = R.cab[k]; if (R.cab.nome && !d.nomeFita) d.nomeFita = R.cab.nome;
  for (const [k] of VAL) if (R.val[k] != null && (d.val[k] == null || d.val[k] === d.lido[k])) { d.val[k] = R.val[k]; d.lido[k] = R.val[k]; } d.duvida = R.duvida;
  if (R.sangrias.length > d.sangrias.length) d.sangrias = R.sangrias.map(s => ({ hora: s.hora, valor: s.valor, ok: s.ok, visto: false }));
  for (const o of R.opnf) if (!d.opnf.some(x => x.nome === o.nome)) d.opnf.push({ cod: o.cod, nome: o.nome, qtd: o.qtd, valor: o.valor, contei: null });
  R.formas.forEach(certa); for (const f of R.formas) { const j = d.formas.find(x => f.cod && x.cod ? x.cod === f.cod : x.nome === f.nome); if (!j) d.formas.push({ cod: f.cod, nome: f.nome, qtd: f.qtd, total: f.total, lido: f.total, ok: f.ok, nova: !!f.nova, origem: 'foto', img: f.img, itens: [], papel: false }); else if (!j.ok && f.ok && j.total === j.lido) Object.assign(j, { total: f.total, lido: f.total, ok: true, img: f.img, qtd: f.qtd ?? j.qtd }); }
  d.formas.sort((a, b) => (a.cod || 999) - (b.cod || 999));
}

/* ---------- 2. conferir ---------- */
function pConferir() {
  const cartao = f => { const e = estado(f), i = D.formas.indexOf(f), n = f.itens.length; return `<button class="forma ${e.c}" data-i="${i}"><span><b>${h(rot(f))}${ehCheque(f) && FL('chequeFoto') ? ` <span class="pill">📷 ${(f.fotos || []).length || 'foto'}</span>` : ''}${f.nova ? ' <span class="pill">forma nova</span>' : ''}${f.ok ? '' : ' <span class="pill warn">olhar valor</span>'}</b><span class="d">${n ? `${n} somada${n > 1 ? 's' : ''}${f.qtd ? ' de ' + f.qtd : ''}` : f.qtd ? f.qtd + (f.qtd > 1 ? ' vendas' : ' venda') : ''}</span></span><span><span class="v">${fN(f.total)}</span><div class="st">${e.c === 'ok' ? '✓ ' : ''}${h(e.t)}</div></span></button>`; };
  const quer = f => precisa(f) || (f.pre && f.itens.length > 0), A = D.formas.filter(quer), B = D.formas.filter(f => !quer(f)), ok = A.filter(f => estado(f).c === 'ok').length;
  $('#tela').innerHTML = `<h2>Some as vendas de cada forma</h2><p class="lead">Toque na forma e some os papéis, venda por venda. Fica verde quando bate com a fita e vermelho quando falta.</p>
   ${D.pre_ids && D.pre_ids.length ? '<div class="aviso ok">As somas que você adiantou já entraram. Complete só as que ainda estão em vermelho.</div>' : ''}${(D.pre_sem || []).map(x => `<div class="aviso bad">Você somou ${fR(x.v)} em ${h(nf(x))}, mas essa forma não está na fita. Veja se foi salva na forma errada.</div>`).join('')}
   ${A.length ? `<div class="aviso ${ok === A.length ? 'ok' : 'info'}">${ok === A.length ? 'Todas as formas de somar bateram.' : `${ok} de ${A.length} conferidas.`}</div>${A.map(cartao).join('')}` : `<div class="aviso">${D.formas.length ? 'Nenhuma forma obrigatória nesta fita.' : 'As formas de pagamento não foram lidas. Fotografe essa parte da fita ou inclua à mão.'}</div>`}
   ${B.length ? `<details class="outras" ${D.abreOutras ? 'open' : ''}><summary>Outras formas (${B.length}), se quiser conferir</summary>${B.map(cartao).join('')}</details>` : ''}
   <button class="btn alt larga" id="bForma" style="margin:4px 0 14px">+ Incluir forma que faltou</button>
   ${D.opnf.length ? `<div class="card"><h3>Fichas de banho</h3><p class="small muted">Conte os papéis de cada tipo.</p>${D.opnf.map((o, i) => { const ok1 = o.contei != null && o.contei === o.qtd; return `<div class="li"><div class="grow"><b>${h(o.nome)}</b><div class="small ${o.contei == null ? 'muted' : ok1 ? 'pos' : 'neg'}">Fita: ${o.qtd ?? '?'}${o.contei == null ? '' : ok1 ? ' · bateu' : ` · ${o.contei < o.qtd ? 'faltam' : 'sobram'} ${Math.abs(o.contei - o.qtd)}`}</div></div><div class="cont"><button data-o="${i}" data-d="-1" aria-label="Menos um">−</button><output>${o.contei ?? '–'}</output><button data-o="${i}" data-d="1" aria-label="Mais um">+</button></div></div>`; }).join('')}</div>` : ''}`;
  $$('.forma').forEach(b => b.onclick = () => calculadora(D.formas[+b.dataset.i])); const dt = $('.outras'); if (dt) dt.ontoggle = () => { D.abreOutras = dt.open; };
  $$('[data-o]').forEach(b => b.onclick = () => { const o = D.opnf[+b.dataset.o]; o.contei = Math.max(0, (o.contei ?? 0) + (+b.dataset.d)); salva(); const y = scrollY; pinta(); scrollTo(0, y); });
  $('#bForma').onclick = () => dlgForma();
}
function dlgForma(f) {
  const d = $('#dlg'), nomes = [...new Set(LEITOR.FORMAS.map(x => x[1]))];
  d.innerHTML = `<form method="dialog"><h3>${f ? 'Valor da fita' : 'Incluir forma'}</h3>${f && f.img ? `<img class="gr" src="${f.img}" alt="Linha da fita" style="margin-bottom:10px">` : ''}<label class="f">Forma de pagamento<input id="q_n" list="q_l" value="${h(f ? f.nome : '')}" autocomplete="off"></label><datalist id="q_l">${nomes.map(n => `<option value="${h(n)}">`).join('')}</datalist><label class="f">Total que está na fita<input id="q_v" inputmode="decimal" value="${f ? fN(f.total) : ''}"></label><div class="row"><button class="btn grow" value="ok">Salvar</button><button class="btn alt" value="x" formnovalidate>Cancelar</button></div></form>`; d.showModal(); if (f) $('#q_v').select();
  $('form', d).onsubmit = ev => { if (ev.submitter && ev.submitter.value !== 'ok') return; const n = NORM($('#q_n').value).trim(), v = pBR($('#q_v').value); if (!n || v == null) { ev.preventDefault(); toast('Preencha a forma e o total'); return; }
    if (f) { f.nome = n; f.total = v; f.ok = true; f.nova = !sabida(n); if (f.nova && !f.origem) f.origem = 'digitada'; certa(f); } else { const k = LEITOR.FORMAS.find(x => x[1] === n && x[0]); f = { cod: k ? k[0] : null, nome: n, qtd: null, total: v, lido: null, ok: true, itens: [], papel: false, nova: !sabida(n), origem: 'digitada' }; certa(f); D.formas.push(f); }
    salva(); if ($('#calc').hidden) pinta(); else desenhaCalc(); };
}

/* ---------- calculadora com bobina ---------- */
let K = null;
const ehCheque = f => /^CHEQUE/.test(NORM(f.nome).trim()), prazoDe = f => /PROX|PRAZO|PRE\b|PRE-/.test(NORM(f.nome));
/* os cheques saem da própria forma de pagamento: valor da fita + fotos tiradas na soma */
const chequesDe = d => [...(d.cheques || []).filter(c => !c.forma), ...d.formas.filter(f => ehCheque(f) && (f.fotos || []).length).map(f => ({ id: 'chq' + (f.cod || NORM(f.nome).replace(/\W/g, '')), forma: f.nome, prazo: prazoDe(f), valor: f.total, bom_para: '', fotos: f.fotos }))];
/* ---------- somas adiantadas: guardadas no servidor durante o turno e juntadas quando a fita chega ---------- */
let NASOMA = false; const AND = () => 'pdv-soma-and-' + (PESSOA.codigo || ''), mesmaF = (a, b) => (a.cod && b.cod && +a.cod === +b.cod) || NORM(a.nome) === NORM(b.nome), todosL = s => s.lotes.flatMap(l => l.itens);
const andam = () => { try { const x = JSON.parse(localStorage.getItem(AND()) || 'null'); return x && x.itens && x.itens.length ? x : null; } catch (e) { return null; } }, guardaAnd = () => { if (!K || !K.pre || K.livre) return; try { localStorage.setItem(AND(), JSON.stringify({ ...K.f, em: Date.now() })); } catch (e) { } }, limpaAnd = () => { try { localStorage.removeItem(AND()); } catch (e) { } };
function telaSomas() {
  NASOMA = true; topo(); const a = andam(), S = SOMAS.filter(s => s.lotes.length || (s.antes || []).length);
  $('#tela').innerHTML = `<h2>Adiantar soma</h2><p class="lead">Some os papéis durante o turno e salve em cada forma. ${LOCAL ? 'Somas da mesma forma se juntam. Fica guardado neste computador.' : 'No fechamento o app junta tudo e você só completa o que faltar.'}</p>
   ${DESF ? `<div class="aviso desf"><span>${DESF.nome ? h(nf(DESF)) + ': ' : ''}${fR(DESF.itens.reduce((t, v) => r2(t + v), 0))} excluído.</span><button class="btn sm alt" id="sDz">Desfazer</button></div>` : ''}
   ${a ? `<div class="card chegou"><b>Você tem uma soma sem salvar</b><div class="small muted">${a.nome ? h(nf(a)) + ' · ' : ''}${a.itens.length} valor(es), ${fR(soma(a))}</div><div class="row" style="margin-top:10px"><button class="btn orange grow" id="sAnd">Continuar</button><button class="btn alt" id="sAx">Descartar</button></div></div>` : ''}
   <button class="btn orange larga" id="sNova" style="min-height:60px;font-size:19px;margin-bottom:16px">🧮 Nova soma</button>
   ${S.length ? `<div class="card"><h3>Já somado</h3>${S.map((s, i) => { const L = todosL(s), u = s.lotes[s.lotes.length - 1]; return `<div class="lin"><button class="forma" data-sm="${i}"><span><b>${h(nf(s))}</b><span class="d">${L.length} valor(es)${u ? ' · última às ' + h(hm(u.em)) + (u.em.slice(0, 10) !== new Date(agoraSrv()).toLocaleDateString('sv-SE') ? ' de ' + dBR(u.em).slice(0, 5) : '') : ' · reiniciada'}</span></span><span><span class="v">${fN(r2(L.reduce((t, x) => t + x, 0)))}</span><div class="st">Abrir</div></span></button>${FL('excluirSoma') ? `<button class="lixo" data-sx="${i}" aria-label="Excluir a soma de ${h(s.nome)}">🗑</button>` : ''}</div>`; }).join('')}</div>` : ''}
   ${S.some(s => s.lotes.length) ? `<div class="row" style="margin-bottom:14px">${FL('imprimirSoma') ? '<button class="btn alt grow" id="sRes">🖨 Imprimir resumo</button>' : ''}${LOCAL ? '<button class="btn alt grow" id="sFim">Terminar turno e limpar</button>' : ''}</div>` : ''}
   ${histLe().length ? `<details class="outras" id="sHist"><summary>Histórico de somas</summary>${histLe().slice(0, 80).map((x, i) => `<div class="li"><div class="grow"><b>${h(nf(x))}</b> <span class="vv">${fR(x.itens.reduce((t, v) => r2(t + v), 0))}</span><div class="small muted">${dBR(x.em).slice(0, 5)} ${h(hm(x.em))} · ${x.exc ? '<b>excluída</b> · ' : ''}${x.itens.length} valor(es): ${x.itens.slice(0, 6).map(fN).join(' + ')}${x.itens.length > 6 ? ' …' : ''}</div></div>${FL('imprimirSoma') ? `<button class="btn sm alt" data-hi="${i}" aria-label="Imprimir de novo">🖨</button>` : ''}</div>`).join('')}</details>` : ''}
   ${SOMAR ? '' : '<button class="btn alt larga" id="sVolta">Voltar</button>'}`;
  if ($('#sRes')) $('#sRes').onclick = () => { const L = S.filter(s => s.lotes.length).map(s => [nf(s), r2(todosL(s).reduce((t, v) => t + v, 0)), todosL(s).length]); cupom('RESUMO DAS SOMAS', [...L.map(x => CUPOM.lr(x[0].slice(0, 20), fN(x[1]))), CUPOM.linha, { t: CUPOM.lr('TOTAL', fN(r2(L.reduce((t, x) => t + x[1], 0)))), b: 1, g: 1 }]); };
  if ($('#sFim')) $('#sFim').onclick = async e => { if (!e.target.dataset.c) { e.target.dataset.c = 1; e.target.textContent = 'Limpar mesmo (fica no histórico)'; return; } SOMAS = (await api('pdvLimpa')).somas; telaSomas(); };
  $$('[data-hi]').forEach(b => b.onclick = () => { const x = histLe()[+b.dataset.hi]; cupom('SOMA DO CAIXA', corpoSoma(nf(x), x.itens), x.em, false, nf(x)); });
  if ($('#sDz')) $('#sDz').onclick = desfaz; $$('[data-sx]').forEach(b => b.onclick = () => { const s = S[+b.dataset.sx]; b.disabled = true; excluiSoma({ cod: s.cod, nome: s.nome, itens: todosL(s), base: todosL(s), antes: s.antes || [] }); });
  $('#sNova').onclick = () => abreSoma({ cod: null, nome: '', itens: [], antes: [] }); if ($('#sVolta')) $('#sVolta').onclick = () => { NASOMA = false; telaInicio(); moldura(); };
  if (a) { $('#sAnd').onclick = () => abreSoma(a); $('#sAx').onclick = e => { if (!e.target.dataset.c) { e.target.dataset.c = 1; e.target.textContent = 'Descartar mesmo'; return; } limpaAnd(); telaSomas(); }; }
  $$('[data-sm]').forEach(b => b.onclick = () => { const s = S[+b.dataset.sm]; abreSoma({ cod: s.cod, nome: s.nome, itens: todosL(s), base: todosL(s), antes: s.antes || [] }); });
}
/* excluir: a soma que está sendo feita (sem salvar) ou uma já salva. Um toque só; dá para desfazer na tela inicial */
let DESF = null;
async function excluiSoma(f) {
  if (GRAVA) return; const salva0 = f.base ? SOMAS.find(x => mesmaF(x, f)) : null; DESF = { nome: f.nome, itens: salva0 ? todosL(salva0) : f.itens.slice(), cod: f.cod || null, antes: f.antes || [], salva: !!salva0 };
  if (salva0) { GRAVA = true; try { SOMAS = (await api('pdvSoma', { modo: 'troca', id: uid(), cod: f.cod, nome: f.nome, itens: [], antes: [] })).somas; histGuarda(f.nome, DESF.itens, true); } catch (e) { DESF = null; GRAVA = false; toast(e.message); return; } GRAVA = false; }
  limpaAnd(); if (K) saiCalc(); else telaSomas(); window.scrollTo(0, 0);
}
async function desfaz() { const x = DESF; DESF = null; if (!x) return; if (!x.salva) { abreSoma({ cod: x.cod, nome: x.nome, itens: x.itens, antes: x.antes }); guardaAnd(); return; } try { SOMAS = (await api('pdvSoma', { modo: 'lote', id: uid(), cod: x.cod, nome: x.nome, itens: x.itens })).somas; toast('Soma de volta em ' + nf(x)); } catch (e) { DESF = x; toast(e.message); } telaSomas(); }
function abreSoma(f) { if (CEL && $('#rodape')) window.scrollTo(0, 0); calculadora({ papel: false, total: null, ok: true, ...f }, true); }
/* histórico das somas salvas: fica no aparelho, só de quem somou, por 40 dias */
const HK = () => 'pdv-hist-' + (PESSOA.codigo || ''), histLe = () => { try { return JSON.parse(localStorage.getItem(HK()) || '[]'); } catch (e) { return []; } };
function histGuarda(nome, itens, exc) { if (!itens.length) return; const lim = new Date(Date.now() - 40 * 86400000).toLocaleString('sv-SE').replace(' ', 'T'); try { localStorage.setItem(HK(), JSON.stringify([{ em: new Date(agoraSrv()).toLocaleString('sv-SE').replace(' ', 'T'), nome, itens, ...(exc ? { exc: 1 } : {}) }, ...histLe()].filter(x => x.em > lim).slice(0, 300))); } catch (e) { } }
let GRAVA = false;
/* forma de pagamento no topo: digita o nome ou o código e aperta Enter; embaixo, as mais usadas por esta pessoa para tocar direto */
const TF = () => { const us = SOMAS.map(x => [x.cod, x.nome]); return [...us, ...LEITOR.FORMAS.filter(x => !us.some(u => mesmaF({ cod: u[0], nome: u[1] }, { cod: x[0], nome: x[1] })))].filter(x => NORM(x[1]).trim() !== 'DINHEIRO'); };
const usadas = () => { const n = {}; [...SOMAS.map(x => x.nome), ...histLe().slice(0, 60).map(x => x.nome)].forEach(x => { n[x] = (n[x] || 0) + 1; }); const T = TF(), pd = T.filter(x => SOMAR_PADRAO.includes(NORM(x[1]).trim())).map(x => x[1]); return [...new Set([...Object.keys(n).sort((a, b) => n[b] - n[a]), ...pd])].map(x => T.find(t => t[1] === x)).filter(Boolean).slice(0, 8); };
function achaDig(q) { q = NORM(q).trim(); if (!q) return usadas(); const T = TF(); if (/^\d+$/.test(q)) return [...T.filter(x => String(x[0] || '') === q), ...T.filter(x => String(x[0] || '') !== q && String(x[0] || '').startsWith(q))].slice(0, 6);
  const pal = q.split(/\s+/), tem = x => { const n = NORM(x[1]); return pal.every(w => n.includes(w)); }, ini = x => NORM(x[1]).startsWith(q) ? 0 : 1; return T.filter(tem).sort((a, b) => ini(a) - ini(b)).slice(0, 6); }
function topoForma(f) { if (!FL('formaTopo')) return ''; if (f.base) return `<div class="ft"><span class="fixa">${h(nf(f))}</span></div>`;
  if (f.nome && !K.tr) { const j = SOMAS.find(x => mesmaF(x, f) && x.lotes.length); return `<div class="ft"><button id="ftT" class="sel"><b>${h(nf(f))}</b><small>${j ? 'junta com ' + fR(todosL(j).reduce((t, v) => r2(t + v), 0)) + ' · ' : ''}trocar</small></button></div>`; }
  return `<div class="ftd"><input id="ffI" autocomplete="off" autocapitalize="characters" enterkeyhint="done" placeholder="Forma: digite o código ou o nome" aria-label="Forma de pagamento: digite o código ou o nome" value="${h(K.q || '')}"><div class="ft" id="ffS"></div></div>`; }
function ligaForma() {
  const i = $('#ffI'); if (!i) return; let L = [];
  const pega = x => { K.tr = false; K.q = ''; K.f.cod = x[0] || null; K.f.nome = x[1]; K.f.mexeu = false; guardaAnd(); const d = K.dep; K.dep = null; desenhaCalc(); if (d) { salvaSoma(d === 'imp'); return; } const b = $('#kSI') || $('#kF'); if (K.f.itens.length && b) b.focus(); };
  const li = () => { L = achaDig(i.value); $('#ffS').innerHTML = L.map((x, k) => `<button type="button" data-ft="${k}">${x[0] ? `<b>${h(x[0])}</b> ` : ''}${h(x[1])}</button>`).join('') || '<span class="nada">Nenhuma forma com esse código ou nome</span>'; $$('[data-ft]').forEach(b => b.onclick = () => pega(L[+b.dataset.ft])); };
  i.oninput = () => { K.q = i.value; li(); }; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (i.value.trim() && L.length) pega(L[0]); else i.blur(); } else if (e.key === 'Escape') { e.stopPropagation(); K.dep = null; i.blur(); } }; li(); if (K.foco) { K.foco = false; i.focus(); }
}
async function salvaSoma(imprimir) {
  if (K && K.livre) return; imprimir = imprimir === true;
  if (GRAVA || (K.t && !soma1())) return; const f = K.f; if (!f.itens.length && !f.base) { limpaAnd(); saiCalc(); return; }
  if (!f.nome) { if (!f.itens.length) { toast('Some pelo menos um valor'); return; } if (FL('formaTopo')) { K.dep = imprimir ? 'imp' : 'so'; K.foco = true; desenhaCalc(); toast('Digite o código ou o nome da forma e aperte Enter'); } else escolheForma(() => salvaSoma(imprimir)); return; }
  const papel = () => { if (imprimir && f.itens.length) cupom('SOMA DO CAIXA', corpoSoma(nf(f), f.itens), null, false, nf(f)); };
  /* só acrescentou no fim? manda só o novo; mexeu no que já estava, reiniciou ou apagou: troca tudo */
  const B = f.base || [], junta = !f.mexeu && B.every((v, i) => f.itens[i] === v); if (junta && f.itens.length === B.length) { limpaAnd(); saiCalc(); papel(); return; }
  f.lote = f.lote || uid(); GRAVA = true; const b = $(imprimir ? '#kSI' : '#kF'), tb = b && b.innerHTML; if (b) { b.disabled = true; b.textContent = 'Salvando…'; }
  try { const j = await api('pdvSoma', { modo: junta ? 'lote' : 'troca', id: f.lote, cod: f.cod, nome: f.nome, itens: junta ? f.itens.slice(B.length) : f.itens, antes: f.antes || [] }); SOMAS = j.somas; histGuarda(f.nome, junta ? f.itens.slice(B.length) : f.itens); limpaAnd(); saiCalc(); toast(`Soma salva em ${nf(f)}`); papel(); } catch (e) { toast(e.off ? 'Sem internet. A soma ficou guardada aqui: salve de novo quando voltar.' : e.message); if (b) { b.disabled = false; b.innerHTML = tb; } } GRAVA = false;
}
function escolheForma(depois) {
  const d = $('#dlg'), us = SOMAS.map(s => [s.cod, s.nome]), T = [...us, ...LEITOR.FORMAS.filter(x => !us.some(u => mesmaF({ cod: u[0], nome: u[1] }, { cod: x[0], nome: x[1] })))].filter(x => NORM(x[1]) !== 'DINHEIRO');
  d.innerHTML = `<form method="dialog"><h3>De qual forma de pagamento é esta soma?</h3>${K.f.itens.length ? `<p style="margin:0 0 8px"><b class="vv">${fR(soma(K.f))}</b> em ${K.f.itens.length} valor(es)</p>` : ''}<label class="f">Procurar<input id="ffB" autocomplete="off"></label><div class="chips ffl" id="ffL"></div><button class="btn alt" value="x">Voltar</button></form>`;
  const li = () => { const q = NORM($('#ffB').value); $('#ffL').innerHTML = T.map((x, i) => [x, i]).filter(([x]) => !q || NORM(x[1]).includes(q)).map(([x, i]) => `<button type="button" data-ff="${i}" ${i < us.length ? 'aria-pressed="true"' : ''}><b>${h(x[1])}</b>${i < us.length ? '<small>junta com a soma de antes</small>' : ''}</button>`).join('') || '<p class="muted">Nenhuma forma com esse nome.</p>'; $$('[data-ff]', d).forEach(b => b.onclick = () => { const x = T[+b.dataset.ff]; K.f.cod = x[0] || null; K.f.nome = x[1]; delete K.f.base; K.f.mexeu = false; d.close(); guardaAnd(); if (depois) depois(); else desenhaCalc(); }); };
  $('#ffB').oninput = li; $('form', d).onsubmit = e => { if (!e.submitter || e.submitter.value !== 'x') e.preventDefault(); }; li(); d.showModal();
}
/** Junta no fechamento o que foi somado neste turno. Cada soma entra uma vez só. */
function juntaPre() {
  if (!D || !SOMAS.length || !D.formas.length || !FL('somar')) return 0; const ini = D.data && /^\d\d:\d\d/.test(D.abertura || '') ? em(D.data + 'T' + D.abertura.slice(0, 5) + ':00') - 3600000 : agoraSrv() - 72000000; let n = 0; D.pre_ids = D.pre_ids || []; D.pre_sem = [];
  for (const s of SOMAS) { const L = s.lotes.filter(l => em(l.em) >= ini && l.itens.length); if (!L.length) continue; const f = D.formas.find(x => mesmaF(x, s)); if (!f) { D.pre_sem.push({ nome: s.nome, v: r2(L.flatMap(l => l.itens).reduce((t, x) => t + x, 0)) }); continue; }
    const jt = f.pre || {}, novos = L.filter(l => !D.pre_ids.includes(l.id)); if (!novos.length) continue; const some = Object.keys(jt).filter(k => !L.some(l => l.id === k)), velho = Object.values(jt).flat();
    if (some.length && velho.every((v, i) => f.itens[i] === v)) { f.itens = [...L.flatMap(l => l.itens), ...f.itens.slice(velho.length)]; f.pre = {}; L.forEach(l => { f.pre[l.id] = l.itens; }); } else { f.itens.push(...novos.flatMap(l => l.itens)); f.pre = jt; novos.forEach(l => { f.pre[l.id] = l.itens; }); }
    D.pre_ids.push(...novos.map(l => l.id)); n++; }
  if (n) salva(); return n;
}
async function buscaPre() { if (!FL('somar')) return; try { SOMAS = (await api('pdvSomas')).somas; } catch (e) { return; } if (D && D.passo === 1 && !K && juntaPre()) pinta(); }
function calculadora(f, pre, livre) { DESF = null; K = { f, t: '', ed: -1, pre: !!pre, livre: !!livre }; $('#calc').hidden = false; document.body.style.overflow = 'hidden'; desenhaCalc(); }
function saiCalc() { $('#calc').hidden = true; document.body.style.overflow = ''; K = null; pinta(); }
/* reiniciar: o que foi somado vai para cima do tracejado, escondido, e não conta mais */
function reinicia() { const f = K.f; if (!f.itens.length) return; f.antes = [...(f.antes || []), { em: new Date(agoraSrv()).toLocaleString('sv-SE').replace(' ', 'T'), itens: f.itens }].slice(-10); f.itens = []; f.papel = false; f.mexeu = true; f.pre = {}; K.ed = -1; K.t = ''; K.ve = false; salva(); guardaAnd(); desenhaCalc(); }
function volta1(i) { const f = K.f, g = f.antes.splice(i, 1)[0]; f.itens = [...g.itens, ...f.itens]; f.mexeu = true; salva(); guardaAnd(); desenhaCalc(); }
/* impressão econômica: 3 valores por linha, sem numeração nem linhas em branco */
const curto = () => FL('papelCurto'), tresCol = L => {
  /* conta armada: enche a coluna de cima para baixo: 1 coluna até 5 valores, depois 2 (3 deixava a letra pequena); o sinal vem na frente a partir da 2ª linha de cada coluna */
  const nc = L.length <= 5 ? 1 : 2, n = Math.ceil(L.length / nc), o = [];
  for (let r = 0; r < n; r++) { const c = []; for (let k = 0; k < nc; k++) { const v = L[k * n + r]; c.push(v == null ? null : [v < 0 ? '-' : r ? '+' : '', fN(Math.abs(v))]); } o.push({ c, t: c.map(x => x ? x[0].padEnd(1) + x[1].padStart(nc > 1 ? 9 : 14) : ' '.repeat(10)).join('|').replace(/[ |]+$/, '') }); }
  return o; };
const corpoSoma = (nome, itens) => curto() ? [...tresCol(itens), { t: CUPOM.lr('TOTAL', fN(r2(itens.reduce((t, v) => t + v, 0)))), b: 1 }, `${itens.length} ${itens.length > 1 ? 'valores somados' : 'valor somado'}`] : [CUPOM.meio(nome || 'Sem forma'), CUPOM.linha, ...itens.map((v, i) => CUPOM.lr(String(i + 1).padStart(3), fN(v) + ' +')), CUPOM.linha, { t: CUPOM.lr('TOTAL', fN(r2(itens.reduce((t, v) => t + v, 0)))), b: 1, g: 1 }];
/* impressoras dos outros computadores do posto. Dentro do painel do Banho (qualquer posto) quem lista e imprime é o próprio painel; fora dele, o servidor do Banho confere este login */
let BURL = '';
async function bServ(acao, dados) { if (!BURL) { BURL = ((await (await fetch('../../resgate-banho/config.js', { cache: 'no-store' })).text()).match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/) || [])[0] || ''; if (!BURL) throw new Error('Não achei o servidor de impressão.'); }
  let j; try { j = await (await fetch(BURL, { method: 'POST', body: JSON.stringify({ acao, tok: (sess() || {}).tok, ...dados }) })).json(); } catch (e) { throw new Error('Sem resposta do servidor de impressão. Tente de novo.'); } if (!j.ok) throw new Error(j.erro || 'Não imprimiu.'); return j; }
function ligaRede() { let pai = null; try { pai = window.parent !== window && window.parent.banhoImpressoras || null; } catch (e) { } CUPOM.rede = !FL('impRede') ? null : pai ? { lista: () => pai.lista(), imprimir: p => pai.imprimir(p) } : LOCAL ? null : { lista: async () => { const j = await bServ('soma_impressoras'); return j.agentes || []; }, imprimir: p => bServ('soma_imprimir', p) }; }
CUPOM.forte = () => FL('somaForte');
async function cupom(titulo, corpo, quando, troca, forma) {
  ligaRede(); const U = CUPOM, a = quando ? new Date(quando) : new Date(agoraSrv()); U.meuPc = PC; try { if (troca || !await U.pronta()) if (!await U.escolhe($('#dlg'), h, { nao: true })) return; if (U.tipo() === 'nao') { toast('Sem imprimir'); return U.imprime([]); }
    const dh = `${pad(a.getDate())}/${pad(a.getMonth() + 1)} ${pad(a.getHours())}:${pad(a.getMinutes())}`, quem = (PESSOA.nome || '').split(' ').slice(0, 2).join(' ');
    await U.imprime(curto() ? [{ t: forma || titulo, b: 1 }, ...corpo.filter(l => l !== U.linha).map(l => l && l.g ? { ...l, g: 0 } : l), ...(quem ? [quem + (D && D.cod ? ' - Turno ' + D.cod : '')] : []), dh.replace(' ', '/' + a.getFullYear() + ' as ')] : [{ t: U.meio(titulo), b: 1 }, ...(EU.posto ? [U.meio(EU.posto)] : []), U.lr((PESSOA.nome || '').split(' ').slice(0, 2).join(' '), `${pad(a.getDate())}/${pad(a.getMonth() + 1)} ${pad(a.getHours())}:${pad(a.getMinutes())}`), ...(D && D.cod ? ['Turno ' + D.cod] : []), U.linha, ...corpo]); toast('Enviado para ' + (U.nome() || 'a impressora')); } catch (e) { toast(e.name === 'NotFoundError' ? 'Nenhuma impressora escolhida' : e.message || 'Não imprimiu'); }
}
async function trocaImp() { ligaRede(); CUPOM.meuPc = PC; if (await CUPOM.escolhe($('#dlg'), h, { nao: true })) toast(CUPOM.tipo() === 'nao' ? 'Não vai imprimir' : 'Vai sair em ' + (CUPOM.nome() || 'sua impressora')); if (K) desenhaCalc(); }
function imprimeSoma(troca) { const f = K.f, s = soma(f); if (!f.itens.length) { toast('Ainda não tem valor somado'); return; }
  cupom('SOMA DO CAIXA', [...corpoSoma(nf(f), f.itens), ...(f.total != null ? [CUPOM.lr('Fita', fN(f.total)), CUPOM.lr(Math.abs(s - f.total) < (CFG.tol || 1) ? 'Bateu' : s < f.total ? 'Falta' : 'Sobra', fN(Math.abs(r2(s - f.total))))] : [])], null, troca, nf(f) || 'SOMA'); }
function fechaCalc() { if (K && K.pre) return salvaSoma(); if (K && K.t && !soma1()) return; $('#calc').hidden = true; document.body.style.overflow = ''; K = null; pinta(); }
function dica(f) { const s = soma(f), d = r2(s - f.total); if (!f.itens.length || Math.abs(d) < CFG.tol) return '';
  if (d > 0) { const x = f.itens.find((v, i) => Math.abs(v - d) < 0.005 && f.itens.indexOf(v) !== i) || f.itens.find(v => Math.abs(v - d) < 0.005); if (x) return `A diferença é igual à venda de ${fN(x)}. Veja se ela foi somada duas vezes ou é de outra forma.`; }
  const c = Math.round(Math.abs(d) * 100); if (c % 9 === 0 && f.qtd && f.itens.length === f.qtd) return 'As vendas estão todas somadas. Pode ter número trocado de lugar (ex.: 54 no lugar de 45).';
  if (d < 0 && f.qtd && f.itens.length < f.qtd) return `A fita mostra ${f.qtd} vendas e você somou ${f.itens.length}.`; return ''; }
const mostra = t => { if (!t) return '0'; const [a, b] = t.split(','); return (+a || 0).toLocaleString('pt-BR') + (b != null ? ',' + b : ''); };
function desenhaCalc() {
  const f = K.f, pre = K.pre, e = pre ? { c: '', t: '' } : estado(f), s = soma(f), dc = pre ? '' : dica(f), AN = f.antes || [];
  $('#calc').innerHTML = `<div class="cx"><div class="ct"><b>${h(K.livre ? 'Calcular sem salvar' : pre ? (FL('formaTopo') ? f.base ? 'Soma' : 'Nova soma' : f.nome || 'Nova soma') : rot(f))}</b>${pre ? `${!K.livre && FL('excluirSoma') && (f.itens.length || f.base) ? '<button id="kD" class="kx kd">🗑 Excluir</button>' : ''}<button id="kX" class="kx" aria-label="Sair sem salvar">Sair</button>` : '<button id="kF">Pronto</button>'}</div>${pre && !K.livre ? topoForma(f) : ''}${f.img ? `<img class="tira" src="${f.img}" alt="Linha da fita: ${h(f.nome)}">` : ''}
   <div class="bob" id="bob">${AN.length ? `<button id="kV" class="corte" aria-expanded="${!!K.ve}">${K.ve ? 'esconder somas anteriores' : `${AN.length > 1 ? AN.length + ' somas anteriores escondidas' : 'soma anterior escondida'}`}</button>${K.ve ? AN.map((g, i) => `<div class="velha">${g.itens.map(v => `<i>${fN(v)}</i>`).join('')}<b>${fN(r2(g.itens.reduce((t, v) => t + v, 0)))}</b><button data-vt="${i}">Usar de novo</button></div>`).join('') : ''}` : ''}${f.itens.length ? f.itens.map((v, i) => `<button data-it="${i}" class="${K.ed === i ? 'ed' : ''}" aria-label="Venda ${i + 1}: ${fN(v)}. Tocar para corrigir"><small>${i + 1}</small><span>${fN(v)}</span><span>+</span></button>`).join('') + `<button disabled style="border-top:1px dashed #999;font-weight:700"><small>${f.itens.length} venda${f.itens.length > 1 ? 's' : ''}</small><span>${fN(s)}</span><span>*</span></button>` : '<p>Digite o valor de cada papel e aperte +</p>'}</div>
   <div class="vis"><div class="l"><span>${K.ed >= 0 ? 'Corrigindo a venda ' + (K.ed + 1) : 'Somado ' + fN(s)}</span>${pre ? `<span>${f.itens.length} valor(es)</span>` : `<button id="kT" style="border:0;background:none;padding:0;font:inherit;text-decoration:underline;cursor:pointer;color:inherit">Fita ${fN(f.total)}${f.ok ? '' : ' (confira)'}</button>`}</div><div class="g">${mostra(K.t)}</div></div>
   ${K.livre || (pre && CEL && FL('calcCel')) ? botoesCel(f) : pre ? (f.itens.length || f.base ? `<div class="kb kpre"><button id="kF">Só salvar</button>${FL('imprimirSoma') ? '<button id="kSI">🖨 Salvar e imprimir</button><button id="kIc" aria-label="Trocar de impressora">⚙</button>' : ''}<button id="kR" aria-label="Reiniciar soma" title="Reiniciar soma">↺</button></div>` : '') : f.itens.length ? `<div class="kb">${FL('imprimirSoma') ? '<button id="kI">🖨 Imprimir</button><button id="kIc" aria-label="Trocar de impressora">⚙</button>' : ''}<button id="kR">↺ Reiniciar soma</button></div>` : ''}
   ${pre ? '' : `<div class="res ${e.c}">${f.papel ? '<span>✓ Conferido fora do app</span><button id="kP" class="btn sm alt" style="color:#fff;border-color:#fff;min-height:36px">Desfazer</button>' : f.itens.length ? `<span>${e.c === 'ok' ? '✓ ' : ''}${h(e.t)}</span><small>${f.qtd ? f.itens.length + ' de ' + f.qtd : ''}</small>` : '<small>Some aqui ou marque abaixo</small>'}</div>`}
   ${!pre && FL('conferiFora') && !f.papel && e.c !== 'ok' ? '<button id="kP" class="fora">✓ Já conferi na calculadora impressa</button>' : ''}
   ${!pre && FL('chequeFoto') && ehCheque(f) ? `<div class="chq">${(f.fotos || []).length ? `<div class="fotos">${f.fotos.map((x, k) => fig(x, `data-cf="${k}"`)).join('')}</div>` : '<span>Foto dos cheques: um por um ou todos juntos</span>'}${botoesFoto('chq', (f.fotos || []).length ? 'Mais uma' : 'Foto')}</div>` : ''}
   ${dc ? `<div class="dica">${h(dc)}</div>` : ''}
   <div class="tec">${[['C', 'c', 'Limpar'], ['⌫', 'e', 'Apagar um número'], [K.ed >= 0 ? 'Tirar' : '−', 'e', K.ed >= 0 ? 'Tirar esta venda' : 'Subtrair'], ['7'], ['8'], ['9'], ['+', 'e mais', 'Somar'], ['4'], ['5'], ['6'], ['1'], ['2'], ['3'], ['0'], ['00'], [',']].map(([t, c, a]) => t === 'C' ? `<button class="c" data-k="C" aria-label="Limpar">C</button>` : `<button class="${c || ''}" data-k="${t}" ${a ? `aria-label="${a}"` : ''}>${t}</button>`).join('')}</div></div>`;
  const tc = $('.tec', $('#calc')); const ordem = ['C', '⌫', K.ed >= 0 ? 'Tirar' : '−', '+', '7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', ',']; ordem.forEach(k => tc.appendChild($(`[data-k="${k}"]`, tc)));
  const mais = $('[data-k="+"]', tc); mais.style.gridColumn = '4'; mais.style.gridRow = '1 / span 5'; $('#bob').scrollTop = K.ed >= 0 ? K.ed * 34 - 60 : 1e6;
  $$('[data-k]', tc).forEach(b => b.onclick = () => tecla(b.dataset.k)); if ($('#kF')) $('#kF').onclick = fechaCalc; if ($('#kSI')) $('#kSI').onclick = () => salvaSoma(true); ligaCel(); if ($('#ftT')) $('#ftT').onclick = () => { K.tr = true; K.q = ''; K.foco = true; desenhaCalc(); }; ligaForma(); if ($('#kD')) $('#kD').onclick = () => excluiSoma(K.f); if ($('#kT')) $('#kT').onclick = () => dlgForma(f); if ($('#kX')) $('#kX').onclick = () => { guardaAnd(); saiCalc(); };
  if ($('#kI')) $('#kI').onclick = () => imprimeSoma(); if ($('#kIc')) $('#kIc').onclick = pre ? trocaImp : () => imprimeSoma(true); if ($('#kR')) $('#kR').onclick = reinicia; if ($('#kV')) $('#kV').onclick = () => { K.ve = !K.ve; desenhaCalc(); }; $$('[data-vt]').forEach(b => b.onclick = () => volta1(+b.dataset.vt));
  if (!pre && ehCheque(f)) { ligaFotos('chq', $('#calc'), async fs => { f.fotos = f.fotos || []; await addFotos(f.fotos, fs); if (K && K.f === f) desenhaCalc(); }); $$('[data-cf]', $('#calc')).forEach(b => b.onclick = () => { f.fotos.splice(+b.dataset.cf, 1); salva(); desenhaCalc(); }); poeFotos(); }
  $$('[data-it]').forEach(b => b.onclick = () => { const i = +b.dataset.it; if (K.ed === i) { K.ed = -1; K.t = ''; } else { K.ed = i; K.t = ''; } desenhaCalc(); }); if ($('#kP')) $('#kP').onclick = () => { f.papel = !f.papel; salva(); if (f.papel) fechaCalc(); else desenhaCalc(); };
}
function soma1(sinal = 1) { const v = pBR(K.t); if (!v) { if (K.t) toast('Digite um valor'); K.t = ''; return !K.t; } K.f.papel = false; if (K.ed >= 0) { K.f.itens[K.ed] = v; K.ed = -1; } else K.f.itens.push(sinal * v); K.t = ''; salva(); guardaAnd(); if (navigator.vibrate) navigator.vibrate(15); return true; }
function tecla(k) {
  if (k === 'C') { K.t = ''; K.ed = -1; } else if (k === '⌫') K.t = K.t.slice(0, -1); else if (k === '+') soma1(); else if (k === '−') soma1(-1); else if (k === 'Tirar') { K.f.itens.splice(K.ed, 1); K.ed = -1; K.t = ''; salva(); guardaAnd(); }
  else if (k === ',') { if (!K.t.includes(',')) K.t = (K.t || '0') + ','; } else for (const c of k) { const [a, b] = K.t.split(','); if (b != null ? b.length < 2 : a.length < 6) K.t = K.t === '0' ? c : K.t + c; }
  desenhaCalc();
}
document.addEventListener('keydown', e => { if (!K || $('#dlg').open || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key; if (k === 'Enter' && !K.t && /^k(SI|F)$/.test(e.target.id) && K.pre) return; if (k === 'Tab' && K.pre && $('#ffI')) { e.preventDefault(); if (K.t) soma1(); K.foco = true; desenhaCalc(); return; } if (/^\d$/.test(k)) tecla(k); else if (k === ',' || k === '.' || k === 'Decimal') tecla(','); else if (k === 'Enter' || k === '+') tecla('+'); else if (k === '-') tecla('−'); else if (k === 'Backspace') tecla('⌫'); else if (k === 'Delete') tecla(K.ed >= 0 ? 'Tirar' : 'C'); else if (k === 'Escape') { K.t = ''; if (K.pre) { guardaAnd(); saiCalc(); } else fechaCalc(); } else return; e.preventDefault(); });

/* ---------- 3. sangrias e despesas ---------- */
/* valor da despesa: o digitado; senão, o que resta da sangria escolhida. Várias notas da mesma sangria somam nela. */
function valDesp(L, x) {
  if (x.valor) return { v: x.valor, de: 'digitado' }; const s = x.sangria == null ? null : D.sangrias[x.sangria]; if (!s || !s.valor) return { v: null, de: '' };
  const G = L.filter(y => y.sangria === x.sangria), dig = r2(G.reduce((t, y) => t + (y.valor || 0), 0)), n = G.filter(y => !y.valor).length, resto = r2(s.valor - dig);
  return resto <= 0 ? { v: null, de: 'passou', resto } : n === 1 ? { v: resto, de: 'sangria', resto } : { v: null, de: 'grupo', resto, n };
}
const rotDesp = e => e.v ? fR(e.v) : e.de === 'grupo' ? `${e.n} notas somam ${fR(e.resto)}` : e.de === 'passou' ? 'As notas já passam da sangria' : 'Valor a definir';
function pSangrias() {
  cruzaCofre();
  const tot = r2(D.sangrias.reduce((s, x) => s + (x.valor || 0), 0)), dif = r2(tot - (D.val.sangrias || 0)), vis = D.sangrias.filter(s => s.visto).length;
  $('#tela').innerHTML = `<h2>Despesas, sangrias e suprimento</h2><p class="lead">Confira as despesas e marque cada sangria que está com o papel na mão.</p>${cofreAviso()}
   <div class="card"><h3>Despesas pagas com dinheiro do caixa</h3><p class="small muted">Tire a foto e escolha a sangria: o valor vem dela. Várias notas podem usar a mesma sangria.</p>
     ${D.despesas.map((x, i) => `<div class="item"><div class="row"><div class="grow"><b class="vv">${rotDesp(valDesp(D.despesas, x))}</b><div class="small muted">${x.sangria != null && D.sangrias[x.sangria] ? `da sangria das ${h(D.sangrias[x.sangria].hora || '–')}` : 'sem sangria escolhida'}${x.descricao ? ' · ' + h(x.descricao) : ''}</div></div><button class="btn sm alt" data-de="${i}">Editar</button></div>${x.fotos.length ? `<div class="fotos" style="margin:8px 0 0">${x.fotos.map(f => fig(f)).join('')}</div>` : ''}</div>`).join('')}
     <button class="btn" id="bDesp">+ Despesa</button></div>
   <div class="card"><h3>Sangrias (${vis} de ${D.sangrias.length})</h3>${D.sangrias.map((s, i) => `<div class="li"><input type="checkbox" id="sg${i}" data-s="${i}" ${s.visto ? 'checked' : ''}><label class="grow" for="sg${i}"><span class="vv">${s.valor == null ? 'valor?' : fR(s.valor)}</span> <span class="small muted">${h(s.hora || '')}${D.despesas.some(d => d.sangria === i) ? ' · despesa' : ''}${CON && CON.pares[i] ? ' · <b class="pos">no cofre ✓</b>' : ''}</span></label><button class="btn sm alt" data-se="${i}">Editar</button></div>`).join('') || '<p class="muted">Nenhuma sangria lida na fita.</p>'}
     <div class="aviso ${Math.abs(dif) < 0.005 ? 'ok' : 'bad'}" style="margin:10px 0">${Math.abs(dif) < 0.005 ? `As sangrias somam ${fR(tot)}, igual à fita.` : `Somam ${fR(tot)} e a fita mostra ${fR(D.val.sangrias || 0)}: ${dif < 0 ? 'faltam' : 'sobram'} ${fR(dif)}.`}</div>
     <button class="btn alt sm" id="bSg">+ Incluir sangria</button></div>
   <div class="card"><div class="li"><input type="checkbox" id="supOk" ${D.supOk ? 'checked' : ''}><label class="grow" for="supOk"><b>Suprimento</b> <span class="vv">${fR(D.val.suprimento || 0)}</span><div class="small muted">${CON && CON.sp.n ? CON.sp.ok ? '<b class="pos">Bate com o que você lançou ✓</b>' : `<b class="neg">Você lançou ${fR(CON.sp.app)} no app. Confira.</b>` : 'Está com o papel do suprimento e o valor é esse'}</div></label></div></div>`;
  $$('[data-s]').forEach(c => c.onchange = () => { D.sangrias[+c.dataset.s].visto = c.checked; salva(); const y = scrollY; pinta(); scrollTo(0, y); }); $('#supOk').onchange = e => { D.supOk = e.target.checked; salva(); };
  $$('[data-cofa]').forEach(b => b.onclick = () => { const x = COFL.find(y => y.id === b.dataset.cofa); dlgItem('ajustes', -1, { tipo: 'SANGRIA_FALTOU', valor: COFRE.valor(x), cofre: x.id, texto: `Lançada no cofre às ${x.em.slice(11, 16)}` }); });
  $$('[data-se]').forEach(b => b.onclick = () => dlgSg(+b.dataset.se)); $('#bSg').onclick = () => dlgSg(-1); $('#bDesp').onclick = () => dlgItem('despesas', -1); $$('[data-de]').forEach(b => b.onclick = () => dlgItem('despesas', +b.dataset.de));
}
function dlgSg(i) { const s = D.sangrias[i] || { valor: null, hora: '' }, d = $('#dlg'); d.innerHTML = `<form method="dialog"><h3>${i < 0 ? 'Incluir' : 'Editar'} sangria</h3><div class="g2"><label class="f">Valor<input id="s_v" inputmode="decimal" value="${s.valor == null ? '' : fN(s.valor)}"></label><label class="f">Hora<input type="time" id="s_h" value="${h(s.hora || '')}"></label></div><div class="row"><button class="btn grow" value="ok">Salvar</button>${i >= 0 ? '<button class="btn danger" value="del">Tirar</button>' : ''}<button class="btn alt" value="x">Cancelar</button></div></form>`; d.showModal();
  $('form', d).onsubmit = ev => { const q = ev.submitter ? ev.submitter.value : 'ok'; if (q === 'x') return; if (q === 'del') { D.sangrias.splice(i, 1); D.despesas.forEach(x => { if (x.sangria === i) x.sangria = null; else if (x.sangria > i) x.sangria--; }); } else { const v = pBR($('#s_v').value); if (!v) { ev.preventDefault(); toast('Digite o valor'); return; } const n = { ...s, valor: v, hora: $('#s_h').value, visto: true }; if (i < 0) D.sangrias.push(n); else D.sangrias[i] = n; } salva(); pinta(); }; }

/* ---------- 4. cheques e ajustes ---------- */
function pOutros() {
  const sf0 = D.val.sf;
  $('#tela').innerHTML = `<h2>Sobra ou falta e ajustes</h2><div class="card sfc"><span aria-hidden="true">${cara(sf0)}</span><div><small>Resultado da fita</small><b class="${sf0 < 0 ? 'neg' : 'pos'}">${sf0 === 0 ? 'Fechou certinho' : quanto(sf0) + ' ' + fR(sf0 || 0)}</b></div></div><p class="lead">Ajuste só se teve no seu turno. Se não teve, é só continuar.</p>${talvezEsqueceu(D) ? cartaoEsq() : ''}
   <div class="card"><h3>Ajustes para o gerente fazer</h3><p class="small muted">Valor errado, venda na forma errada, sangria esquecida. Escreva ou grave um áudio.</p>${D.ajustes.map((x, i) => `<div class="item"><div class="row"><div class="grow"><b>${h(rotAj(x.tipo))}</b><div class="small">${x.valor ? `<b>${fR(x.valor)}</b> ` : ''}${h(x.texto || '')}</div></div><button class="btn sm alt" data-ae="${i}">Editar</button></div>${x.audio ? `<audio controls data-f="${h(JSON.stringify(x.audio))}" style="width:100%;margin-top:8px"></audio>` : ''}${x.fotos.length ? `<div class="fotos" style="margin:8px 0 0">${x.fotos.map(f => fig(f)).join('')}</div>` : ''}</div>`).join('')}<button class="btn" id="bAj">+ Ajuste</button></div>`;
  ligaEsq(); $('#bAj').onclick = () => dlgItem('ajustes', -1); $$('[data-ae]').forEach(b => b.onclick = () => dlgItem('ajustes', +b.dataset.ae));
}
/* transcrição do áudio: usa o ditado do próprio navegador, em português. Devolve { fim() → texto } ou null se o aparelho não tiver. */
const FALA = window.SpeechRecognition || window.webkitSpeechRecognition;
function transcreve(trilha, aoMudar) {
  if (!FALA) return null; let vivo = true, pronto = '', agora = '', rec = null, erros = 0, solta = null;
  const abre = () => { rec = new FALA(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = e => { agora = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) pronto = (pronto + ' ' + t).trim(); else agora += ' ' + t; } aoMudar((pronto + ' ' + agora).trim()); };
    rec.onerror = e => { if (e.error !== 'no-speech') erros++; }; rec.onend = () => { if (vivo && erros < 3) setTimeout(() => { if (vivo) abre(); else if (solta) solta(); }, 80); else if (solta) solta(); };
    try { rec.start(trilha); } catch (e) { try { rec.start(); } catch (x) { erros = 9; } } };
  abre(); return { async fim() { vivo = false; if (erros < 3) { const p = new Promise(r => { solta = r; setTimeout(r, 2500); }); try { rec.stop(); } catch (e) { } await p; } return (pronto + ' ' + (pronto.endsWith(agora.trim()) ? '' : agora)).trim(); } };
}
let TRANS = false; try { TRANS = localStorage.getItem('pdv-transcrever') === '1'; } catch (e) { }
/* janela única de despesa, cheque e ajuste */
function dlgItem(col, i, pre) {
  const DEP = col === 'depois' ? i : ''; if (DEP) { col = 'ajustes'; i = -1; }
  const X = i >= 0 ? JSON.parse(JSON.stringify(D[col][i])) : { id: uid(), fotos: [], ...(col === 'despesas' ? { valor: null, descricao: '', sangria: D.sangrias.length === 1 ? 0 : null, data: D.data || hoje() } : col === 'cheques' ? { prazo: false, valor: null, bom_para: '' } : { tipo: 'SANGRIA', texto: '', de: null, para: null, valor: null, venda: '', audio: null, ...pre }) };
  const d = $('#dlg'), tit = { despesas: 'despesa', cheques: 'cheque', ajustes: 'ajuste' }[col]; let G = null;
  const colhe = () => { const g = id => $('#' + id); if (g('i_v')) X.valor = pBR(g('i_v').value); if (g('i_d')) X.descricao = g('i_d').value.trim(); if (g('i_b')) X.bom_para = g('i_b').value; if (g('i_t')) X.tipo = g('i_t').value; if (g('i_x')) X.texto = g('i_x').value.trim(); if (g('i_de')) X.de = pBR(g('i_de').value); if (g('i_pa')) X.para = pBR(g('i_pa').value); if (g('i_ve')) X.venda = g('i_ve').value.trim(); if (g('i_fd')) X.forma_de = g('i_fd').value; if (g('i_fp')) X.forma_para = g('i_fp').value; };
  const val = (id, rot, v) => `<label class="f">${rot}<input id="${id}" inputmode="decimal" value="${v == null ? '' : fN(v)}"></label>`;
  const sel = (id, rot, v) => `<label class="f">${rot}<select id="${id}"><option value="">Escolher</option>${[...new Set(LEITOR.FORMAS.map(x => x[1]))].sort().map(n => `<option ${n === v ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
  const pinta1 = () => {
    let c = ''; if (col === 'despesas') { const O = D.despesas.filter((_, k) => k !== i), e = valDesp([...O, X], X); c = `${D.sangrias.length ? `<div class="f" style="margin-top:12px">De qual sangria saiu?<div class="chips">${D.sangrias.map((s, k) => { const n = O.filter(y => y.sangria === k).length; return `<button type="button" data-sg="${k}" aria-pressed="${X.sangria === k}"><b>${fR(s.valor || 0)}</b><small>${h(s.hora || '–')}${n ? ` · já tem ${n} nota${n > 1 ? 's' : ''}` : ''}</small></button>`; }).join('')}<button type="button" data-sg="" aria-pressed="${X.sangria == null}"><b>Não sei</b><small>o gerente vê</small></button></div></div>` : ''}<div class="aviso ${e.v ? 'ok' : e.de === 'passou' ? 'bad' : 'info'}" id="i_r">${e.v ? 'Valor desta despesa: ' : ''}${rotDesp(e)}</div><div class="g2">${val('i_v', 'Valor da nota (opcional)', X.valor)}<label class="f">O que foi? (opcional)<input id="i_d" value="${h(X.descricao)}" placeholder="ex.: água mineral"></label></div>`; }
    if (col === 'cheques') c = `<div class="seg"><button type="button" data-pz="0" aria-pressed="${!X.prazo}">À vista</button><button type="button" data-pz="1" aria-pressed="${!!X.prazo}">A prazo</button></div><div class="g2">${val('i_v', 'Valor', X.valor)}${X.prazo ? `<label class="f">Bom para<input type="date" id="i_b" value="${h(X.bom_para)}"></label>` : ''}</div>`;
    if (col === 'ajustes') c = `<label class="f">O que aconteceu?<select id="i_t">${TIPOS_AJ.map(([k, n]) => `<option value="${k}" ${k === X.tipo ? 'selected' : ''}>${n}</option>`).join('')}</select></label><div class="g2">${X.tipo === 'SANGRIA' ? val('i_de', 'Está lançado', X.de) + val('i_pa', 'O certo é', X.para) : X.tipo === 'TELA' ? `<label class="f">Nº da venda<input id="i_ve" inputmode="numeric" value="${h(X.venda)}"></label>${val('i_v', 'Valor', X.valor)}${sel('i_fd', 'Está em', X.forma_de)}${sel('i_fp', 'O certo é', X.forma_para)}` : X.tipo === 'OUTRO' ? '' : val('i_v', X.tipo === 'SANGRIA_FALTOU' ? 'Valor da sangria' : X.tipo === 'DINHEIRO_FALTOU' ? 'Dinheiro contado' : 'Valor', X.valor)}</div><label class="f">Explique<textarea id="i_x" placeholder="${FALTOU.includes(X.tipo) ? 'Com quem ficou o dinheiro? Ex.: entreguei ao caixa que entrou depois de mim' : 'Escreva aqui ou grave um áudio'}">${h(X.texto)}</textarea></label>
      <div class="grava">${X.audio && !G ? `<audio controls data-f="${h(JSON.stringify(X.audio))}"></audio><button type="button" class="btn sm danger" id="aX">Apagar</button>` : `<button type="button" class="btn ${G ? 'rec' : 'alt'}" id="aG">${G ? '⏹ Parar <span id="aT">0:00</span>' : '🎙 Gravar áudio'}</button>${FALA && FL('transcrever') ? `<label class="tr"><input type="checkbox" id="aTr" ${TRANS ? 'checked' : ''} ${G ? 'disabled' : ''}>Também transcrever</label>` : ''}`}</div>`;
    d.innerHTML = `<form method="dialog"><h3>${i < 0 ? 'Incluir' : 'Editar'} ${tit}</h3>${X.fotos.length ? `<div class="fotos">${X.fotos.map((f, k) => fig(f, `type="button" data-rf="${k}"`)).join('')}</div>` : ''}${col === 'despesas' ? botoesFoto('item', X.fotos.length ? 'Mais uma foto' : 'Foto da nota') : ''}${c}${G || col === 'despesas' ? '' : botoesFoto('item', col === 'cheques' ? 'Foto do cheque' : 'Foto')}<div class="row" style="margin-top:14px"><button class="btn orange grow" value="ok">${DEP ? 'Enviar ao gerente' : 'Salvar'}</button>${i >= 0 ? '<button class="btn danger" value="del">Tirar</button>' : ''}<button class="btn alt" value="x">Cancelar</button></div></form>`;
    ligaFotos('item', d, async fs => { colhe(); await addFotos(X.fotos, fs); pinta1(); }); $$('[data-rf]', d).forEach(b => b.onclick = () => { colhe(); X.fotos.splice(+b.dataset.rf, 1); pinta1(); });
    $$('[data-sg]', d).forEach(b => b.onclick = () => { colhe(); X.sangria = b.dataset.sg === '' ? null : +b.dataset.sg; pinta1(); }); if (col === 'despesas') $('#i_v').onchange = () => { colhe(); pinta1(); };
    $$('[data-pz]', d).forEach(b => b.onclick = () => { colhe(); X.prazo = b.dataset.pz === '1'; pinta1(); }); if ($('#i_t')) $('#i_t').onchange = () => { colhe(); pinta1(); };
    if ($('#aTr')) $('#aTr').onchange = e => { TRANS = e.target.checked; try { localStorage.setItem('pdv-transcrever', TRANS ? '1' : '0'); } catch (x) { } };
    if ($('#aG')) $('#aG').onclick = async () => { colhe(); if (G) { G.stop(); return; } try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const m = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)); const g = new MediaRecorder(st, m ? { mimeType: m, audioBitsPerSecond: 32000 } : {}); const P = [], t0 = Date.now(); G = g; g.ondataavailable = e => P.push(e.data);
        /* alguns celulares não deixam gravar e transcrever ao mesmo tempo: mede o som para não mandar áudio mudo */
        let pico = 0, ac = null; const antes = X.texto || ''; const T = TRANS && FALA && FL('transcrever') ? transcreve(st.getAudioTracks()[0], t => { const q = $('#i_x'); if (q) q.value = (antes + ' ' + t).trim(); }) : null;
        if (T) try { ac = new (window.AudioContext || window.webkitAudioContext)(); const an = ac.createAnalyser(), bf = new Float32Array(an.fftSize); ac.createMediaStreamSource(st).connect(an); const ol = () => { if (!ac) return; an.getFloatTimeDomainData(bf); for (const x of bf) if (Math.abs(x) > pico) pico = Math.abs(x); setTimeout(ol, 120); }; ol(); } catch (e) { ac = null; pico = 1; } const tk = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000), e = $('#aT'); if (e) e.textContent = Math.floor(s / 60) + ':' + pad(s % 60); if (s >= 180) g.stop(); }, 500);
        g.onstop = async () => { clearInterval(tk); st.getTracks().forEach(t => t.stop()); const cancel = g.cancelado; if (d.open) colhe(); G = null; if (cancel) { if (T) T.fim(); if (ac) { ac.close(); ac = null; } return; }
          let mudo = false; if (T) { const bt = $('#aG'); if (bt) { bt.disabled = true; bt.textContent = 'Transcrevendo…'; } const t = await T.fim(); mudo = !!ac && ac.state === 'running' && pico < 0.002; if (ac) { ac.close(); ac = null; } if (d.open && $('#i_x')) colhe(); if (t) { X.texto = (antes + ' ' + t).trim(); X.transcrito = true; } toast(t ? mudo ? 'Ficou só o texto: este celular não grava e transcreve juntos.' : 'Confira o texto transcrito.' : mudo ? 'Não saiu som. Grave de novo sem a transcrição.' : 'Não consegui transcrever. O áudio vai do mesmo jeito.'); }
          if (!mudo) X.audio = { k: await guardaBlob(new Blob(P, { type: (g.mimeType || 'audio/webm').split(';')[0] })), seg: Math.round((Date.now() - t0) / 1000) }; if (g.depois) g.depois(); else pinta1(); }; g.start(); pinta1(); } catch (e) { toast('Libere o microfone para este site e tente de novo.'); } };
    if ($('#aX')) $('#aX').onclick = () => { colhe(); X.audio = null; pinta1(); }; poeFotos();
    $('form', d).onsubmit = ev => { const q = ev.submitter ? ev.submitter.value : 'ok'; if (q === 'x') { if (G) { G.cancelado = true; G.stop(); } return; } if (q === 'del') { D[col].splice(i, 1); salva(); pinta(); return; }
      ev.preventDefault(); colhe(); const fim = () => { if (col === 'despesas' && !X.fotos.length && !X.valor) { toast('Tire a foto da nota'); pinta1(); return; } if (col === 'ajustes' && !X.texto && !X.audio && X.de == null && !X.valor && !X.fotos.length) { toast('Escreva ou grave o que precisa ajustar'); pinta1(); return; } if (col === 'ajustes' && FALTOU.includes(X.tipo) && !(X.valor > 0)) { toast('Digite o valor'); pinta1(); return; } if (col === 'cheques' && !X.valor && !X.fotos.length) { toast('Digite o valor ou tire a foto'); pinta1(); return; } if (DEP) { enviaDepois(DEP, X, d); return; } if (i < 0) D[col].push(X); else D[col][i] = X; if (col === 'ajustes' && FALTOU.includes(X.tipo)) D.faltaMesmo = false; salva(); d.close(); pinta(); };
      if (G) { G.depois = fim; G.stop(); } else fim(); };
  };
  d.oncancel = () => { if (G) { G.cancelado = true; G.stop(); } }; pinta1(); d.showModal();
}

async function enviaDepois(id, X, d) { if (ENVIANDO) return; ENVIANDO = true; const b = $('button[value=ok]', d); b.disabled = true; try { await sobe([...X.fotos, ...(X.audio ? [X.audio] : [])], 'PDV ajuste', t => { b.textContent = t; }); await api('pdvAjuste', { id, ajuste: { ...X, fotos: X.fotos.map(limpaF), audio: X.audio ? limpaF(X.audio) : null } }); for (const f of [...X.fotos, ...(X.audio ? [X.audio] : [])]) if (f.k) op('blob', 'readwrite', s => s.delete(f.k)).catch(() => { }); d.close(); toast('Ajuste enviado ao gerente'); await atualiza(); if (!D) telaInicio(); } catch (e) { toast(e.message || 'Não consegui enviar.'); b.disabled = false; b.textContent = 'Tentar de novo'; } ENVIANDO = false; }

/* ---------- 5. enviar ---------- */
let ENVIANDO = false;
const limpaF = f => ({ asset: f.asset, mime: f.mime, ...(f.nome ? { nome: f.nome } : {}), ...(f.seg ? { seg: f.seg } : {}) });
async function sobe(lista, nome, diz) { const F = lista.filter(f => !f.asset); for (const [i, f] of F.entries()) { diz(`Enviando arquivo ${i + 1} de ${F.length}…`); const bl = await op('blob', 'readonly', s => s.get(f.k)); if (!bl) throw new Error('Um arquivo sumiu do aparelho. Anexe de novo antes de enviar.'); const j = await api('pdvArquivo', { nome: `${nome} ${f.k}`, mime: bl.type, b64: await ARQ.b64(bl) }); f.asset = j.id; f.mime = bl.type; if (D) salva(); } }
function pendencias() { cruzaCofre(); const p = []; const fc = faltaCampo(); if (fc.length) p.push([0, 'Falta preencher: ' + fc.join(', '), 1]); else if (situ(D) === 'bad') p.push([0, 'A conta do dinheiro não fecha com a fita']); if (turnoRuim(D)) p.push([0, turnoRuim(D)]);
  for (const f of D.formas) { const e = estado(f); if (e.c === 'bad') p.push([1, `${rot(f)}: ${e.t.toLowerCase().replace('r$', 'R$')}`]); else if (!e.c && precisa(f)) p.push([1, `${rot(f)}: ainda não somada`]); } for (const o of D.opnf) if (o.contei !== o.qtd) p.push([1, `${o.nome}: ${o.contei == null ? 'não contada' : `contou ${o.contei}, a fita mostra ${o.qtd}`}`]);
  if (talvezEsqueceu(D)) p.push([3, `Falta de ${fR(D.val.sf)} com valor informado 0,00: esqueceu a sangria ou o dinheiro?`]);
  const nv = D.sangrias.filter(s => !s.visto).length; if (nv) p.push([2, `${nv} sangria(s) sem marcar`]); cofFalta().forEach(x => p.push([2, `${fR(COFRE.valor(x))} lançado para o cofre às ${x.em.slice(11, 16)} não está na fita`])); if (CON && CON.sp.n && !CON.sp.ok) p.push([2, `Suprimento: você lançou ${fR(CON.sp.app)} no app e a fita mostra ${fR(CON.sp.fita || 0)}`]); const t = r2(D.sangrias.reduce((s, x) => s + (x.valor || 0), 0)); if (D.val.sangrias != null && Math.abs(t - D.val.sangrias) > 0.004) p.push([2, 'As sangrias não somam o total da fita']); return p; }
/** Foto da fita já assinada, do suprimento até a assinatura: sem ela o fechamento não vai (liga/desliga fotoAss). No celular só pela câmera; no computador pode vir de arquivo */
const faltaAss = () => FL('fotoAss') && !(D.assinada || []).length;
function assHtml() {
  if (!FL('fotoAss')) return ''; const A = D.assinada || [];
  return `<div class="card" id="cAss"${A.length ? '' : ' style="border:2px solid var(--orange)"'}><h3>${A.length ? '✅ ' : ''}Foto da fita assinada</h3><p class="${A.length ? 'small muted' : ''}" style="margin:0 0 10px">${A.length ? 'Dá para ler os valores e a assinatura? Se não, tire outra.' : 'Assine a fita e fotografe a parte de baixo: do <b>SUPRIMENTO</b> até a <b>assinatura</b>.'}</p>${A.length ? `<div class="fotos">${A.map((f, i) => fig(f, `type="button" data-ta="${i}"`)).join('')}</div>` : ''}<div class="row"><button type="button" class="btn ${A.length ? 'alt' : 'orange'}" data-cam="ass">📷 ${A.length ? 'Tirar outra' : 'Tirar a foto'}</button>${CEL ? '' : '<label class="btn alt">📎 Anexar foto<input type="file" accept="image/*" data-foto="ass"></label>'}</div>${!A.length && podeCel() ? '<p class="small muted" style="margin:10px 0 0">Este computador não tem câmera? Toque em "Continuar no celular".</p>' : ''}</div>`;
}
function ligaAss() {
  if (!$('#cAss')) return; poeFotos(); const refaz = () => { const s = $('#e_s') ? $('#e_s').value : ''; D.obs = $('#e_o').value.trim(); salva(); pinta(); if ($('#e_s')) $('#e_s').value = s; $('#cAss').scrollIntoView({ block: 'center' }); };
  ligaFotos('ass', $('#cAss'), async fs => { const f = fs.filter(x => !ehPdf({ mime: x.type })); if (!f.length) return toast('Aqui precisa ser uma foto, não PDF.'); D.assinada = D.assinada || []; await addFotos(D.assinada, f); refaz(); }); $$('[data-ta]').forEach(b => b.onclick = () => { D.assinada.splice(+b.dataset.ta, 1); refaz(); });
}
function pEnviar() {
  const v = D.val, sf = v.sf, P = pendencias(), nome = PESSOA.nome || '';
  $('#tela').innerHTML = `<div class="rosto"><span class="e" role="img" aria-label="${sf < 0 ? 'Pensativo' : 'Sorrindo'}">${cara(sf)}</span><div class="q ${sf < 0 ? 'falta' : 'sobra'}">${sf == null ? '' : sf === 0 ? 'Fechou certinho' : quanto(sf) + ' ' + fR(sf)}</div>${pedido(D) ? `<p style="margin:6px 0 0">Com o ajuste pedido de ${fR(pedido(D))}: <b class="${depoisAj(D) < 0 ? 'neg' : 'pos'}">${depoisAj(D) === 0 ? 'fecha certinho' : quanto(depoisAj(D)).toLowerCase() + ' ' + fR(depoisAj(D))}</b>. O gerente ainda vai conferir.</p>` : sf <= -1 ? '<p class="muted" style="margin:6px 0 0">Vale conferir de novo sangria por sangria e as formas abaixo.</p>' : ''}</div>
   <div class="card" style="margin-top:12px">${P.length ? `<h3>Antes de enviar, veja</h3>${P.map(([s, t]) => `<div class="li"><span class="grow">${h(t)}</span><button class="btn sm alt" data-ir="${s}">Ver</button></div>`).join('')}` : '<div class="aviso ok" style="margin:0">Tudo conferido.</div>'}</div>
   <div class="card"><h3>Resumo</h3><table class="conta">${vis().filter(([k]) => k !== 'sf').map(([k, n]) => [n, v[k]]).map(([a, b]) => `<tr><td>${a}</td><td>${b < 0 ? '− ' : ''}${fN(Math.abs(b || 0))}</td></tr>`).join('')}<tr class="t"><td>${quanto(sf) || 'Resultado'}</td><td class="${sf < 0 ? 'neg' : 'pos'}">${fN(Math.abs(sf || 0))}</td></tr></table>
   <p class="small muted" style="margin:10px 0 0">${D.formas.length} formas · ${D.sangrias.length} sangrias · despesas: ${D.despesas.length} · cheques: ${chequesDe(D).length} · ajustes: ${D.ajustes.length}</p></div>
   ${assHtml()}
   <div class="card"><label class="f">Recado para o gerente (se quiser)<textarea id="e_o">${h(D.obs)}</textarea></label>${FL('senhaEnvio') ? `<label class="f" style="margin:14px 0 0">${h(nome)}, digite a sua senha para enviar<input id="e_s" type="password" inputmode="${/^\d+$/.test(PESSOA.codigo || '') && PESSOA.tipo !== 'senha' ? 'numeric' : 'text'}" autocomplete="off" name="pin-envio" class="pin" maxlength="40"></label><p class="small muted" style="margin:4px 0 0">É a senha do seu acesso. Com ela você assina que conferiu os valores com os papéis que vai entregar.</p>` : `<label class="li" style="cursor:pointer"><input type="checkbox" id="e_c" ${D.assina ? 'checked' : ''}><span class="grow"><b>${h(nome)}</b><br><span class="small muted">Conferi este fechamento e os valores estão certos com os papéis que vou entregar.</span></span></label>`}</div>
   <div id="e_p"></div>`;
  ligaAss(); $$('[data-ir]').forEach(b => b.onclick = () => ir(+b.dataset.ir)); $('#e_o').onchange = e => { D.obs = e.target.value.trim(); salva(); }; if ($('#e_c')) $('#e_c').onchange = e => { D.assina = e.target.checked; salva(); }; if ($('#e_s')) $('#e_s').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } };
}
async function enviar() {
  if (ENVIANDO) return; D.obs = $('#e_o').value.trim(); const P = pendencias(); if (P.some(p => p[2])) { toast(P[0][1]); return; } if (faltaAss()) { toast('Falta a foto da fita assinada'); $('#cAss').scrollIntoView({ block: 'center' }); return; } const PEDE = !!$('#e_s'), senha = PEDE ? $('#e_s').value : ''; if (PEDE ? !senha : !D.assina) { toast(PEDE ? 'Digite a sua senha para enviar' : 'Marque que você conferiu para assinar'); $(PEDE ? '#e_s' : '#e_c').focus(); return; }
  const b = $('#bEnvia'); if (P.length && !b.dataset.c1) { b.dataset.c1 = 1; b.textContent = `Enviar mesmo com ${P.length} pendência${P.length > 1 ? 's' : ''}`; return; }
  ENVIANDO = true; b.disabled = true; const diz = t => { $('#e_p').innerHTML = `<div class="aviso info lendo"><span>${h(t)}</span></div>`; $('#e_p').scrollIntoView({ block: 'center' }); };
  try { if (PEDE) { diz('Conferindo a senha…'); await api('pdvSenha', { senha }); } await sobe(todasFotos(D), `PDV ${D.data} turno ${D.cod}`, diz);
    diz('Gravando o fechamento…'); const L = limpaF;
    const mudou = vis().filter(([k]) => D.lido[k] != null && D.lido[k] !== D.val[k]).map(([k, n]) => ({ campo: n, foto: D.lido[k], digitado: D.val[k] })); D.formas.forEach(f => { if (f.lido != null && f.lido !== f.total) mudou.push({ campo: f.nome, foto: f.lido, digitado: f.total }); });
    const doc = { data: D.data, cod: D.cod, caixa: D.caixa, turno: D.turno, abertura: D.abertura, fechamento: D.fechamento, nomeFita: D.nomeFita, val: D.val, lido: D.lido, mudou, supOk: !!D.supOk, pre_ids: D.pre_ids || [], sangrias: D.sangrias.map(s => ({ hora: s.hora, valor: s.valor, visto: !!s.visto, ok: true })), opnf: D.opnf, formas: D.formas.map(f => ({ cod: f.cod, nome: f.nome, qtd: f.qtd, total: f.total, itens: f.itens, papel: !!f.papel, nova: !!f.nova, origem: f.origem || '', ok: true, precisa: precisa(f), st: estado(f).c, dif: f.itens.length ? r2(soma(f) - f.total) : null })),
      despesas: D.despesas.map(x => { const e = valDesp(D.despesas, x), s = x.sangria == null ? null : D.sangrias[x.sangria]; return { ...x, fotos: x.fotos.map(L), valor: e.v, valor_de: e.de, ...(e.de === 'grupo' ? { grupo_n: e.n, grupo_valor: e.resto } : {}), sangria_valor: s ? s.valor : null, sangria_hora: s ? s.hora || '' : '' }; }), cheques: chequesDe(D).map(x => ({ ...x, fotos: x.fotos.map(L) })), ajustes: D.ajustes.map(x => ({ ...x, fotos: x.fotos.map(L), audio: x.audio ? L(x.audio) : null })), fotos: [...D.fotos.map(L), ...(D.assinada || []).map(f => ({ ...L(f), ass: 1 }))], obs: D.obs, faltaMesmo: !!D.faltaMesmo };
    await api('pdvEnviar', { doc, corrige: D.corrige || '', senha }); await apagaRasc(D); const sf = D.val.sf; await atualiza(); D = null; await lerRasc(); if (RECS.some(x => !x.visto)) telaRecados(sf); else telaInicio(); moldura(); window.scrollTo(0, 0); toast(sf < 0 ? 'Enviado. Você pode conferir por mais ' + (CFG.ver_min ?? 10) + ' minutos.' : 'Enviado! Você pode conferir por mais ' + (CFG.ver_min ?? 10) + ' minutos.');
  } catch (e) { if (e.senha && $('#e_s')) { $('#e_s').value = ''; $('#e_s').focus(); } $('#e_p').innerHTML = `<div class="aviso bad">${h(e.message || 'Não consegui enviar.')} ${e.off ? 'Toque em enviar de novo quando a internet voltar.' : ''}</div>`; b.disabled = false; b.textContent = 'Tentar enviar de novo'; b.dataset.c1 = 1; }
  ENVIANDO = false;
}

/* ---------- proteção dos dados na tela ----------
 * Nenhum site consegue proibir o print do celular. Aqui: nome da pessoa por cima de tudo, tela coberta ao sair do app, sem imprimir, copiar ou salvar imagem. */
function protege() { if (!FL('antiPrint')) return;
  const m = document.createElement('div'); m.id = 'marca'; m.setAttribute('aria-hidden', 'true'); document.body.appendChild(m); const cob = document.createElement('div'); cob.id = 'cobre'; cob.setAttribute('popover', 'manual'); cob.innerHTML = '<b>PDV Fechamento</b><span>Dados internos do posto</span>'; document.body.appendChild(cob);
  const pt = () => { const d = new Date(), t = `${(PESSOA.nome || '').split(' ').slice(0, 2).join(' ')} · ${PESSOA.codigo || ''} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; document.documentElement.style.setProperty('--mk', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='300' height='170'><text x='10' y='120' transform='rotate(-24 150 85)' font-family='Arial' font-size='15' font-weight='700' fill='#5A6677' fill-opacity='.2'>${h(t)}</text></svg>`)}")`); }; pt(); setInterval(pt, 60000);
  const cobre = on => { try { if (on !== cob.matches(':popover-open')) cob[on ? 'showPopover' : 'hidePopover'](); } catch (e) { } }; document.addEventListener('visibilitychange', () => cobre(document.hidden)); window.addEventListener('blur', () => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') return; cobre(true); }); window.addEventListener('focus', () => cobre(false)); document.addEventListener('pointerdown', () => { if (!document.hidden) cobre(false); }, true);
  ['contextmenu', 'copy', 'cut', 'dragstart'].forEach(t => document.addEventListener(t, e => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }));
  document.addEventListener('keyup', e => { if (e.key === 'PrintScreen') { cobre(true); try { navigator.clipboard.writeText(''); } catch (x) { } setTimeout(() => cobre(false), 1500); } }); document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && /^[ps]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); toast('Imprimir e salvar estão bloqueados aqui'); } }, true);
}

/* ---------- começo ---------- */
async function atualiza() { const j = await api('pdvLista', PCLOCAL ? { pc: PCLOCAL } : {}); PC = j.pc || PC; DESP = j.desp || []; OFF = ''; if (j.agora) ATRASO = em(j.agora) - Date.now(); ENVIADOS = j.lista || []; PESSOA = { ...PESSOA, ...(j.pessoa || {}) }; if (j.cfg) { LEITOR.aprender(Object.entries(j.cfg.formas || {})); RECS = j.recados || []; SOMAS = j.somas || []; COFL = j.cofre || []; CFG = { ...j.cfg, def: j.cfg.def || {}, formas: j.cfg.formas || {}, tol: j.cfg.tol > 0 ? +j.cfg.tol : 1 }; LEITOR.aprender(Object.keys(CFG.def).filter(n => CFG.def[n].m !== 'igual')); try { localStorage.setItem('pdv-cfg', JSON.stringify(CFG)); } catch (e) { } } }
(async () => {
  $('#bApps').onclick = () => LU.menuApps(); LU.config({ app: 'pdvfechamento', nome: 'PDV Fechamento', servidor: C.API_URL, aoSair: () => { }, aoMudar: () => location.reload() });
  if (CEL && !LOCAL && !SOMAR && !DOBANHO && !sess()) { try { const c = JSON.parse(localStorage.getItem('pdv-cfg') || 'null'); if (c && c.def) CFG = c; } catch (e) { } const ir1 = (() => { try { const v = sessionStorage.getItem('pdv-entrar'); sessionStorage.removeItem('pdv-entrar'); return v; } catch (e) { return ''; } })(); if (FL('calcCel') && !ir1) { SEMLOGIN = true; topo(); telaSemLogin(); return; } }
  if (DOBANHO) document.body.classList.add('largo');
  const s = LOCAL ? { pessoa: {} } : sess() || await LU.entrar(); if (!s) { $('#tela').innerHTML = '<div class="aviso">Entre com o seu código para usar o app.</div>'; return; } PESSOA = DOBANHO ? {} : (LU.sessao() || s).pessoa || {}; if (DOBANHO) $('#bApps').hidden = true;
  try { const c = JSON.parse(localStorage.getItem('pdv-cfg') || 'null'); if (c && c.def) { CFG = c; LEITOR.aprender(Object.entries(c.formas || {})); LEITOR.aprender(Object.keys(c.def).filter(n => c.def[n].m !== 'igual')); } } catch (e) { }
  if (SOMAR) { $('#bApps').hidden = true; $('h1').firstChild.textContent = 'Calculadora pré-fechamento '; $('#tela').innerHTML = '<p class="muted">Carregando…</p>'; try { await atualiza(); protege(); $('#sub').textContent = ''; if (!FL('somar')) { $('#tela').innerHTML = '<div class="aviso">As somas adiantadas estão desligadas no app Conferência de Caixas. Fale com o gerente.</div>'; return; } telaSomas(); } catch (e) { $('#tela').innerHTML = `<div class="aviso bad">${h(e.message)}</div><button class="btn alt" onclick="location.reload()">Tentar de novo</button>`; } return; }
  await lerRasc(); if (!DOBANHO) protege(); telaInicio(); moldura(); if (!CEL) { const ag = await ARQ.agente(); if (ag) PCLOCAL = ag.nome || ''; }
  try { await atualiza(); if (DOBANHO) protege(); await lerRasc(); if (!D) { telaInicio(); moldura(); } if (CEL) { buscaCaixas(); if (!D && !K) perguntaContinua(); } vaiMeta(); setInterval(() => { if (!document.hidden && !D && !$('#dlg').open) vaiMeta(); }, 120000); } catch (e) { if (e.cod === 'SEM_ACESSO') { $('#tela').innerHTML = `<div class="aviso bad">${h(e.message)}</div><button class="btn alt" onclick="LU.menuApps()">Outros apps</button>`; return; } OFF = e.message; if (!D) telaInicio(); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
