/* PDV Fechamento 1.0.0 (26/12/2026) – conferência do caixa pelo operador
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
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3800); }

const SOMAR_PADRAO = ['NOTAS A COBRAR', 'CTF', 'CTF BR', 'DEPOSITO DE CLIENTE', 'CHEQUE', 'REDE FROTA', 'AUTORIZACAO MANUAL', 'PICHILAU+'];
let CFG = { def: {}, tol: 1 }, PESSOA = {}, ENVIADOS = [], RASC = [], D = null, OFF = '';
const PASSOS = ['Fita', 'Conferir', 'Sangrias', 'Ajustes', 'Enviar'];
const VAL = [['suprimento', 'Suprimento'], ['dinheiro', 'Dinheiro de venda'], ['trocos', 'Trocos em dinheiro'], ['sangrias', 'Sangrias em dinheiro'], ['retiradas', 'Retiradas'], ['liquido', 'Líquido dinheiro'], ['informado', 'Dinheiro informado'], ['sf', 'Sobra (+) ou falta (−)']];
const TIPOS_AJ = [['SANGRIA', 'Sangria com valor errado'], ['SANGRIA_FALTOU', 'Esqueci de lançar sangria ou dinheiro'], ['SUPRIMENTO', 'Suprimento não lançado ou errado'], ['TELA', 'Venda que voltou pra tela / forma de pagamento errada'], ['OUTRO', 'Outro ajuste']];

/* ---------- guarda no aparelho (rascunho e fotos) ---------- */
let dbp = null;
const idb = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('pdv-fechamento', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rasc'); r.result.createObjectStore('blob'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const op = async (loja, modo, f) => { const b = await idb(); return new Promise((ok, no) => { const t = b.transaction(loja, modo), q = f(t.objectStore(loja)); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
const URLS = new Map();
async function guardaBlob(b) { const k = uid(); URLS.set(k, URL.createObjectURL(b)); await op('blob', 'readwrite', s => s.put(b, k)); return k; }
async function urlDe(x) { const c = x.k || x.asset; if (URLS.has(c)) return URLS.get(c); let b = x.k ? await op('blob', 'readonly', s => s.get(x.k)) : null; if (!b && x.asset) { const j = await api('pdvBaixar', { id: x.asset }); const t = atob(j.b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); b = new Blob([u], { type: j.mime }); } if (!b) return ''; const u = URL.createObjectURL(b); URLS.set(c, u); return u; }
let ts = null; function salva() { if (!D) return; D.mexido = Date.now(); const id = D.id, foto = JSON.parse(JSON.stringify(D)); clearTimeout(ts); ts = setTimeout(() => op('rasc', 'readwrite', s => s.put(foto, id)).catch(() => toast('O aparelho está sem espaço para guardar o rascunho.')), 150); }
async function lerRasc() { try { RASC = ((await op('rasc', 'readonly', s => s.getAll())) || []).filter(x => String(x.dono) === String(PESSOA.codigo)).sort((a, b) => b.mexido - a.mexido); } catch (e) { RASC = []; } }
const todasFotos = d => [...d.fotos, ...d.despesas.flatMap(x => x.fotos), ...d.cheques.flatMap(x => x.fotos), ...d.ajustes.flatMap(x => [...x.fotos, ...(x.audio ? [x.audio] : [])])];
async function apagaRasc(d) { clearTimeout(ts); await op('rasc', 'readwrite', s => s.delete(d.id)); for (const f of todasFotos(d)) if (f.k) await op('blob', 'readwrite', s => s.delete(f.k)).catch(() => { }); }

/* ---------- servidor ---------- */
async function api(acao, dados) {
  const s = LU.sessao(); if (!s) throw new Error('Entre com o seu código.'); let r, j;
  try { r = await fetch(C.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action: acao, tok: s.tok }, dados || {})) }); } catch (e) { const x = new Error('Sem internet agora. O que você fez está guardado no aparelho.'); x.off = true; throw x; }
  try { j = await r.json(); } catch (e) { throw new Error('O servidor não respondeu direito. Tente de novo.'); }
  if (j.erro === 'SESSAO') { await LU.expirou(); location.reload(); throw new Error(j.msg); }
  if (j.ok === false) { const x = new Error(j.msg || j.erro); x.cod = j.erro; throw x; } return j;
}
const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };

/* ---------- regras ---------- */
const soma = f => r2((f.itens || []).reduce((s, x) => s + x, 0));
/* o gerente define cada forma (somar, não precisa, é a mesma que outra); sem definição vale o padrão */
const defDe = n => CFG.def[NORM(n).replace(/\s+/g, ' ').trim()] || null;
const sabida = n => { n = NORM(n).replace(/\s+/g, ' ').trim(); return !!defDe(n) || LEITOR.FORMAS.some(x => NORM(x[1]).replace(/\s+/g, ' ').trim() === n); };
function certa(f) { const d = defDe(f.nome); if (d) { f.nova = false; if (d.m === 'igual' && d.de) { const k = LEITOR.FORMAS.find(x => x[1] === d.de); f.nome = d.de; if (k && k[0]) f.cod = k[0]; } } else if (f.nova && sabida(f.nome)) f.nova = false; return f; }
const precisa = f => { const d = defDe(f.nome); if (d) return d.m === 'somar'; if (f.nova) return true; const n = NORM(f.nome).trim(); return SOMAR_PADRAO.some(x => { x = NORM(x).trim(); return x === n || (/^(CHEQUE|AUTORIZACAO MANUAL|DEPOSITO)/.test(x) && n.startsWith(x)); }); };
function estado(f) { if (f.papel) return { c: 'ok', t: 'Conferi no papel' }; if (!f.itens.length) return { c: '', t: precisa(f) ? 'Tocar para somar' : 'Opcional' }; const d = r2(soma(f) - f.total);
  if (Math.abs(d) < 0.005) return { c: 'ok', t: 'Bateu', d }; if (Math.abs(d) < CFG.tol) return { c: 'ok', t: `Bateu (dif. ${fR(d)})`, d }; return { c: 'bad', t: (d < 0 ? 'Falta ' : 'Passou ') + fR(d), d }; }
const E1 = v => r2(v.suprimento + v.dinheiro - v.trocos - v.sangrias - v.retiradas), okV = v => VAL.every(([k]) => v[k] != null);
function contaFecha(v) { return okV(v) && Math.abs(E1(v) - v.liquido) < 0.005 && Math.abs(r2(v.informado - v.liquido) - v.sf) < 0.005; }
const rot = f => D.formas.filter(x => x.nome === f.nome).length > 1 && f.cod ? `${f.nome} (${f.cod})` : f.nome;
const cara = sf => sf == null ? '' : sf >= 0 ? '😄' : '🤔';
const quanto = sf => sf == null ? '' : sf > 0 ? 'Sobra' : sf < 0 ? 'Falta' : 'Certinho';
const faltaCampo = () => { const f = []; if (!D.cod) f.push('número do turno'); if (!/^\d{4}-\d{2}-\d{2}$/.test(D.data || '')) f.push('data'); for (const [k, n] of VAL) if (D.val[k] == null) f.push(n.toLowerCase()); return f; };
const passoOk = i => i === 0 ? !faltaCampo().length : i === 1 ? D.formas.length > 0 && D.formas.filter(precisa).every(f => estado(f).c === 'ok') : i === 2 ? D.sangrias.every(s => s.visto) && D.viu > 2 : i === 3 ? D.viu > 3 : false;

function novo() { return { id: '', rid: uid(), dono: PESSOA.codigo, criado: new Date().toISOString(), passo: 0, viu: 0, data: '', cod: null, caixa: null, turno: null, abertura: '', fechamento: '', nomeFita: '', val: Object.fromEntries(VAL.map(([k]) => [k, null])), lido: {}, duvida: [], sangrias: [], opnf: [], formas: [], fotos: [], despesas: [], cheques: [], ajustes: [], obs: '' }; }

/* ---------- moldura ---------- */
function moldura() {
  const dentro = !!D; $('#passos').hidden = !dentro; $('#rodape').hidden = !dentro; const pl = $('#placar'); pl.hidden = !dentro || D.val.sf == null;
  $('#sub').textContent = dentro ? (D.cod ? 'Turno ' + D.cod : 'Turno novo') + (D.data ? ' · ' + dBR(D.data) : '') : (PESSOA.nome || 'Escada BR');
  if (!dentro) return; const sf = D.val.sf; pl.className = sf < 0 ? 'falta' : 'sobra'; pl.innerHTML = `<i aria-hidden="true">${cara(sf)}</i><b><small>${quanto(sf)}</small>${fR(sf || 0)}</b>`;
  $('#passos').innerHTML = PASSOS.map((p, i) => `<li ${i === D.passo ? 'aria-current="step"' : ''} class="${passoOk(i) ? 'feito' : ''}"><button data-p="${i}">${p}</button></li>`).join('');
  $$('#passos button').forEach(b => b.onclick = () => ir(+b.dataset.p));
  $('#rodape').innerHTML = `<div><button class="btn alt" id="bVolta">${D.passo ? 'Voltar' : 'Sair'}</button>${D.passo < 4 ? `<button class="btn p" id="bVai">Continuar: ${D.passo === 2 ? 'cheques e ajustes' : PASSOS[D.passo + 1].toLowerCase()}</button>` : '<button class="btn orange p" id="bEnvia">Assinar e enviar</button>'}</div>`;
  $('#bVolta').onclick = () => D.passo ? ir(D.passo - 1) : inicio(); if ($('#bVai')) $('#bVai').onclick = () => ir(D.passo + 1); if ($('#bEnvia')) $('#bEnvia').onclick = enviar;
}
function ir(p) { D.passo = p; D.viu = Math.max(D.viu, p); salva(); pinta(); window.scrollTo(0, 0); }
function pinta() { if (!D) return telaInicio(); [pFita, pConferir, pSangrias, pOutros, pEnviar][D.passo](); moldura(); poeFotos(); }
function poeFotos() { $$('img[data-f]').forEach(async i => { try { const u = await urlDe(JSON.parse(i.dataset.f)); if (u) i.src = u; } catch (e) { i.alt = 'Foto não abriu'; } i.onclick = () => verFoto(i.src); }); $$('audio[data-f]').forEach(async a => { try { a.src = await urlDe(JSON.parse(a.dataset.f)); } catch (e) { } }); }
const fig = (f, tira) => `<figure><img data-f="${h(JSON.stringify({ k: f.k, asset: f.asset }))}" alt="Foto">${tira ? `<button ${tira} aria-label="Tirar esta foto">✕</button>` : ''}</figure>`;
function verFoto(u) { const d = $('#dlg'); d.innerHTML = `<img class="gr" src="${u}" alt="Foto ampliada"><form method="dialog"><button class="btn larga" style="margin-top:12px">Fechar</button></form>`; d.showModal(); }
async function reduz(f) { let b; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { b = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Esta foto não abriu. Tire outra.')); i.src = URL.createObjectURL(f); }); } const k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)); }
const botoesFoto = (id, rot) => `<div class="row"><label class="btn">📷 ${rot || 'Tirar foto'}<input type="file" accept="image/*" capture="environment" data-foto="${id}"></label><label class="btn alt">Escolher da galeria<input type="file" accept="image/*" multiple data-foto="${id}"></label></div>`;
async function addFotos(lista, fs) { for (const f of fs) { try { lista.push({ k: await guardaBlob(await reduz(f)) }); } catch (e) { toast(e.message || 'Esta foto não abriu. Tire outra.'); } } salva(); }

/* ---------- início ---------- */
async function inicio() { D = null; await lerRasc(); telaInicio(); moldura(); window.scrollTo(0, 0); }
function telaInicio() {
  const st = { ENVIADO: ['', 'Enviado'], DEVOLVIDO: ['bad', 'Voltou para corrigir'], CONFERIDO: ['ok', 'Conferido'] };
  $('#tela').innerHTML = `<h2>Olá, ${h((PESSOA.nome || '').split(' ')[0].toLowerCase().replace(/^./, c => c.toUpperCase()))}</h2><p class="lead">Fechou o turno no B2Click? Fotografe a fita e confira aqui.</p>
   ${OFF ? `<div class="aviso">${h(OFF)}</div>` : ''}
   <button class="btn orange larga" id="bNovo" style="min-height:64px;font-size:19px;margin-bottom:16px">📷 Fechar meu caixa</button>
   ${RASC.length ? `<div class="card"><h3>Para terminar</h3>${RASC.map((r, i) => `<div class="li"><div class="grow"><b>${r.cod ? 'Turno ' + h(r.cod) : 'Turno sem número'}</b><div class="small muted">${r.data ? dBR(r.data) + ' · ' : ''}parou em ${PASSOS[r.passo].toLowerCase()}</div></div><button class="btn sm" data-r="${i}">Continuar</button><button class="btn sm danger" data-x="${i}" aria-label="Apagar rascunho">Apagar</button></div>`).join('')}</div>` : ''}
   <div class="card"><h3>Meus fechamentos</h3>${ENVIADOS.length ? ENVIADOS.map((e, i) => { const s = st[e.status] || ['', e.status]; return `<div class="li"><span style="font-size:28px" aria-hidden="true">${cara(e.val.sf)}</span><div class="grow"><b>Turno ${h(e.cod)}</b> · ${dBR(e.data)}<div class="small ${e.val.sf < 0 ? 'neg' : 'pos'}">${quanto(e.val.sf)} ${fR(e.val.sf)}</div>${e.status === 'DEVOLVIDO' ? `<div class="small neg">${h(e.motivo || '')}</div>` : ''}</div><div style="text-align:right"><span class="pill ${s[0]}">${s[1]}</span>${e.status !== 'CONFERIDO' ? `<br><button class="btn sm alt" data-c="${i}" style="margin-top:6px">Corrigir</button>` : ''}</div></div>`; }).join('') : '<p class="muted" style="margin:0">Os turnos que você enviar aparecem aqui.</p>'}</div>`;
  $('#bNovo').onclick = () => { D = novo(); D.id = D.rid; pinta(); };
  $$('[data-r]').forEach(b => b.onclick = () => { D = RASC[+b.dataset.r]; pinta(); });
  $$('[data-x]').forEach(b => b.onclick = async () => { if (!b.dataset.c1) { b.dataset.c1 = 1; b.textContent = 'Apagar mesmo'; return; } await apagaRasc(RASC[+b.dataset.x]); inicio(); });
  $$('[data-c]').forEach(b => b.onclick = () => { const e = JSON.parse(JSON.stringify(ENVIADOS[+b.dataset.c])); D = Object.assign(novo(), e, { dono: PESSOA.codigo, passo: 1, viu: 4, corrige: e.id, id: e.id, lido: e.lido || {}, duvida: [] }); salva(); pinta(); });
}

/* ---------- 1. fita ---------- */
let LENDO = '', PARTES = [];
function pFita() {
  const f = faltaCampo(), v = D.val, leu = D.fotos.length > 0 || D.manual, fecha = contaFecha(v);
  $('#tela').innerHTML = `<h2>Fotografe a fita do fechamento</h2><p class="lead">Do "Fechamento turno" até a assinatura. Se for comprida, tire 2 ou 3 fotos seguidas, de perto, com boa luz e a fita esticada.</p>
   <div class="card">${D.fotos.length ? `<div class="fotos">${D.fotos.map((x, i) => fig(x, `data-tf="${i}"`)).join('')}</div>` : ''}
   ${LENDO ? `<div class="aviso info lendo" id="lendo"><span>${h(LENDO)}</span></div>` : botoesFoto('fita', D.fotos.length ? 'Mais uma foto' : 'Fotografar a fita')}
   ${!leu && !LENDO ? '<button class="btn alt sm" id="bMao" style="margin-top:10px">Digitar sem foto</button>' : ''}</div>
   ${leu && !LENDO ? `${f.length ? `<div class="aviso bad">Não consegui ler: ${h(f.join(', '))}. Olhe na fita e digite.</div>` : fecha ? '<div class="aviso ok">A conta da fita fecha. Só confira se os números estão iguais ao papel.</div>' : '<div class="aviso bad">A conta não fecha: algum valor abaixo está diferente da fita. Confira um por um.</div>'}
   <div class="card"><h3>Turno</h3><div class="g2"><label class="f ${D.cod ? '' : 'falta'}">Número do turno<input data-c="cod" inputmode="numeric" value="${h(D.cod ?? '')}" placeholder="ex.: 5185"></label><label class="f ${D.data ? '' : 'falta'}">Data de abertura<input type="date" data-c="data" value="${h(D.data)}"></label>
     <label class="f">Caixa<input data-c="caixa" inputmode="numeric" value="${h(D.caixa ?? '')}"></label><label class="f">Turno<input data-c="turno" inputmode="numeric" value="${h(D.turno ?? '')}"></label></div></div>
   <div class="card"><h3>Movimento em dinheiro</h3><div class="g2">${VAL.map(([k, n]) => `<label class="f ${v[k] == null ? 'falta' : D.duvida.includes(k) && !fecha ? 'duv' : ''}">${n}<input data-v="${k}" inputmode="${k === 'sf' ? 'text' : 'decimal'}" value="${v[k] == null ? '' : fN(v[k])}"></label>`).join('')}</div>
   <p class="small muted" style="margin:0">Falta vai com sinal de menos, assim: −12,50.</p></div>` : ''}`;
  if ($('#bMao')) $('#bMao').onclick = () => { D.manual = true; D.data = D.data || hoje(); D.val.retiradas = 0; salva(); pinta(); };
  $$('[data-foto="fita"]').forEach(i => i.onchange = () => { const fs = [...i.files]; if (fs.length) lerFita(fs); });
  $$('[data-tf]').forEach(b => b.onclick = () => { D.fotos.splice(+b.dataset.tf, 1); salva(); pinta(); });
  $$('[data-c]').forEach(i => i.onchange = () => { const k = i.dataset.c; D[k] = k === 'data' ? i.value : parseInt(i.value, 10) || null; salva(); pinta(); });
  $$('[data-v]').forEach(i => i.onchange = () => { const k = i.dataset.v; D.val[k] = pBR(i.value.replace(/[−–]/g, '-')); D.duvida = D.duvida.filter(x => x !== k); if (k === 'dinheiro') { const f0 = D.formas.find(x => x.nome === 'DINHEIRO'); if (f0 && D.val[k] != null) f0.total = D.val[k]; } salva(); pinta(); });
}
async function lerFita(fs) {
  const alvo = D; const diz = t => { LENDO = t; const e = $('#lendo span'); if (e) e.textContent = t; };
  LENDO = 'Abrindo a foto…'; pinta(); let ruim = 0; if (!alvo.fotos.length) PARTES = [];
  for (const [i, f] of fs.entries()) { const pre = fs.length > 1 ? `Foto ${i + 1} de ${fs.length}: ` : ''; await addFotos(alvo.fotos, [f]); if (D === alvo) { pinta(); }
    try { const p = await LEITOR.ler(f, t => diz(pre + t)); if (p.pistas < 2) ruim++; else PARTES.push(p); } catch (e) { console.error(e); ruim++; } }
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
  const cartao = f => { const e = estado(f), i = D.formas.indexOf(f), n = f.itens.length; return `<button class="forma ${e.c}" data-i="${i}"><span><b>${h(rot(f))}${f.nova ? ' <span class="pill">forma nova</span>' : ''}${f.ok ? '' : ' <span class="pill warn">olhar valor</span>'}</b><span class="d">${n ? `${n} somada${n > 1 ? 's' : ''}${f.qtd ? ' de ' + f.qtd : ''}` : f.qtd ? f.qtd + (f.qtd > 1 ? ' vendas' : ' venda') : ''}</span></span><span><span class="v">${fN(f.total)}</span><div class="st">${e.c === 'ok' ? '✓ ' : ''}${h(e.t)}</div></span></button>`; };
  const A = D.formas.filter(precisa), B = D.formas.filter(f => !precisa(f)), ok = A.filter(f => estado(f).c === 'ok').length;
  $('#tela').innerHTML = `<h2>Some as vendas de cada forma</h2><p class="lead">Toque na forma e some os papéis, venda por venda. Fica verde quando bate com a fita e vermelho quando falta.</p>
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
function calculadora(f) { K = { f, t: '', ed: -1 }; $('#calc').hidden = false; document.body.style.overflow = 'hidden'; desenhaCalc(); }
function fechaCalc() { if (K && K.t && !soma1()) return; $('#calc').hidden = true; document.body.style.overflow = ''; K = null; pinta(); }
function dica(f) { const s = soma(f), d = r2(s - f.total); if (!f.itens.length || Math.abs(d) < CFG.tol) return '';
  if (d > 0) { const x = f.itens.find((v, i) => Math.abs(v - d) < 0.005 && f.itens.indexOf(v) !== i) || f.itens.find(v => Math.abs(v - d) < 0.005); if (x) return `A diferença é igual à venda de ${fN(x)}. Veja se ela foi somada duas vezes ou é de outra forma.`; }
  const c = Math.round(Math.abs(d) * 100); if (c % 9 === 0 && f.qtd && f.itens.length === f.qtd) return 'As vendas estão todas somadas. Pode ter número trocado de lugar (ex.: 54 no lugar de 45).';
  if (d < 0 && f.qtd && f.itens.length < f.qtd) return `A fita mostra ${f.qtd} vendas e você somou ${f.itens.length}.`; return ''; }
const mostra = t => { if (!t) return '0'; const [a, b] = t.split(','); return (+a || 0).toLocaleString('pt-BR') + (b != null ? ',' + b : ''); };
function desenhaCalc() {
  const f = K.f, e = estado(f), s = soma(f), dc = dica(f);
  $('#calc').innerHTML = `<div class="cx"><div class="ct"><b>${h(rot(f))}</b><button id="kF">Pronto</button></div>${f.img ? `<img class="tira" src="${f.img}" alt="Linha da fita: ${h(f.nome)}">` : ''}
   <div class="bob" id="bob">${f.itens.length ? f.itens.map((v, i) => `<button data-it="${i}" class="${K.ed === i ? 'ed' : ''}" aria-label="Venda ${i + 1}: ${fN(v)}. Tocar para corrigir"><small>${i + 1}</small><span>${fN(v)}</span><span>+</span></button>`).join('') + `<button disabled style="border-top:1px dashed #999;font-weight:700"><small>${f.itens.length} venda${f.itens.length > 1 ? 's' : ''}</small><span>${fN(s)}</span><span>*</span></button>` : '<p>Digite o valor de cada papel e aperte +</p>'}</div>
   <div class="vis"><div class="l"><span>${K.ed >= 0 ? 'Corrigindo a venda ' + (K.ed + 1) : 'Somado ' + fN(s)}</span><button id="kT" style="border:0;background:none;padding:0;font:inherit;text-decoration:underline;cursor:pointer;color:inherit">Fita ${fN(f.total)}${f.ok ? '' : ' (confira)'}</button></div><div class="g">${mostra(K.t)}</div></div>
   <div class="res ${e.c}">${f.papel ? '<span>✓ Conferi no papel</span><button id="kP" class="btn sm alt" style="color:#fff;border-color:#fff;min-height:36px">Desfazer</button>' : f.itens.length ? `<span>${e.c === 'ok' ? '✓ ' : ''}${h(e.t)}</span><small>${f.qtd ? f.itens.length + ' de ' + f.qtd : ''}</small>` : '<small>Já somou por fora?</small><button id="kP" class="btn sm" style="background:#13509B;color:#fff;min-height:36px">Conferi no papel</button>'}</div>
   ${dc ? `<div class="dica">${h(dc)}</div>` : ''}
   <div class="tec">${[['C', 'c', 'Limpar'], ['⌫', 'e', 'Apagar um número'], [K.ed >= 0 ? 'Tirar' : '−', 'e', K.ed >= 0 ? 'Tirar esta venda' : 'Subtrair'], ['7'], ['8'], ['9'], ['+', 'e mais', 'Somar'], ['4'], ['5'], ['6'], ['1'], ['2'], ['3'], ['0'], ['00'], [',']].map(([t, c, a]) => t === 'C' ? `<button class="c" data-k="C" aria-label="Limpar">C</button>` : `<button class="${c || ''}" data-k="${t}" ${a ? `aria-label="${a}"` : ''}>${t}</button>`).join('')}</div></div>`;
  const tc = $('.tec', $('#calc')); const ordem = ['C', '⌫', K.ed >= 0 ? 'Tirar' : '−', '+', '7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', ',']; ordem.forEach(k => tc.appendChild($(`[data-k="${k}"]`, tc)));
  const mais = $('[data-k="+"]', tc); mais.style.gridColumn = '4'; mais.style.gridRow = '1 / span 5'; $('#bob').scrollTop = K.ed >= 0 ? K.ed * 34 - 60 : 1e6;
  $$('[data-k]', tc).forEach(b => b.onclick = () => tecla(b.dataset.k)); $('#kF').onclick = fechaCalc; $('#kT').onclick = () => dlgForma(f);
  $$('[data-it]').forEach(b => b.onclick = () => { const i = +b.dataset.it; if (K.ed === i) { K.ed = -1; K.t = ''; } else { K.ed = i; K.t = ''; } desenhaCalc(); }); if ($('#kP')) $('#kP').onclick = () => { f.papel = !f.papel; salva(); if (f.papel) fechaCalc(); else desenhaCalc(); };
}
function soma1(sinal = 1) { const v = pBR(K.t); if (!v) { if (K.t) toast('Digite um valor'); K.t = ''; return !K.t; } K.f.papel = false; if (K.ed >= 0) { K.f.itens[K.ed] = v; K.ed = -1; } else K.f.itens.push(sinal * v); K.t = ''; salva(); if (navigator.vibrate) navigator.vibrate(15); return true; }
function tecla(k) {
  if (k === 'C') { K.t = ''; K.ed = -1; } else if (k === '⌫') K.t = K.t.slice(0, -1); else if (k === '+') soma1(); else if (k === '−') soma1(-1); else if (k === 'Tirar') { K.f.itens.splice(K.ed, 1); K.ed = -1; K.t = ''; salva(); }
  else if (k === ',') { if (!K.t.includes(',')) K.t = (K.t || '0') + ','; } else for (const c of k) { const [a, b] = K.t.split(','); if (b != null ? b.length < 2 : a.length < 6) K.t = K.t === '0' ? c : K.t + c; }
  desenhaCalc();
}
document.addEventListener('keydown', e => { if (!K || $('#dlg').open) return; const k = e.key; if (/^\d$/.test(k)) tecla(k); else if (k === ',' || k === '.' || k === 'Decimal') tecla(','); else if (k === 'Enter' || k === '+') tecla('+'); else if (k === '-') tecla('−'); else if (k === 'Backspace') tecla('⌫'); else if (k === 'Delete') tecla(K.ed >= 0 ? 'Tirar' : 'C'); else if (k === 'Escape') { K.t = ''; fechaCalc(); } else return; e.preventDefault(); });

/* ---------- 3. sangrias e despesas ---------- */
function pSangrias() {
  const tot = r2(D.sangrias.reduce((s, x) => s + (x.valor || 0), 0)), dif = r2(tot - (D.val.sangrias || 0)), vis = D.sangrias.filter(s => s.visto).length;
  $('#tela').innerHTML = `<h2>Sangrias, suprimento e despesas</h2><p class="lead">Marque cada sangria que está com o papel na mão.</p>
   <div class="card"><h3>Sangrias (${vis} de ${D.sangrias.length})</h3>${D.sangrias.map((s, i) => `<div class="li"><input type="checkbox" id="sg${i}" data-s="${i}" ${s.visto ? 'checked' : ''}><label class="grow" for="sg${i}"><span class="vv">${s.valor == null ? 'valor?' : fR(s.valor)}</span> <span class="small muted">${h(s.hora || '')}${D.despesas.some(d => d.sangria === i) ? ' · despesa' : ''}</span></label><button class="btn sm alt" data-se="${i}">Editar</button></div>`).join('') || '<p class="muted">Nenhuma sangria lida na fita.</p>'}
     <div class="aviso ${Math.abs(dif) < 0.005 ? 'ok' : 'bad'}" style="margin:10px 0">${Math.abs(dif) < 0.005 ? `As sangrias somam ${fR(tot)}, igual à fita.` : `Somam ${fR(tot)} e a fita mostra ${fR(D.val.sangrias || 0)}: ${dif < 0 ? 'faltam' : 'sobram'} ${fR(dif)}.`}</div>
     <button class="btn alt sm" id="bSg">+ Incluir sangria</button></div>
   <div class="card"><div class="li"><input type="checkbox" id="supOk" ${D.supOk ? 'checked' : ''}><label class="grow" for="supOk"><b>Suprimento</b> <span class="vv">${fR(D.val.suprimento || 0)}</span><div class="small muted">Está com o papel do suprimento e o valor é esse</div></label></div></div>
   <div class="card"><h3>Despesas pagas com dinheiro do caixa</h3><p class="small muted">Tire foto do recibo e digite o valor. O gerente termina o lançamento no fundo fixo.</p>
     ${D.despesas.map((x, i) => `<div class="item"><div class="row"><div class="grow"><b class="vv">${fR(x.valor)}</b><div class="small muted">${h(x.descricao || 'sem descrição')}</div></div><button class="btn sm alt" data-de="${i}">Editar</button></div>${x.fotos.length ? `<div class="fotos" style="margin:8px 0 0">${x.fotos.map(f => fig(f)).join('')}</div>` : ''}</div>`).join('')}
     <button class="btn" id="bDesp">+ Despesa</button></div>`;
  $$('[data-s]').forEach(c => c.onchange = () => { D.sangrias[+c.dataset.s].visto = c.checked; salva(); const y = scrollY; pinta(); scrollTo(0, y); }); $('#supOk').onchange = e => { D.supOk = e.target.checked; salva(); };
  $$('[data-se]').forEach(b => b.onclick = () => dlgSg(+b.dataset.se)); $('#bSg').onclick = () => dlgSg(-1); $('#bDesp').onclick = () => dlgItem('despesas', -1); $$('[data-de]').forEach(b => b.onclick = () => dlgItem('despesas', +b.dataset.de));
}
function dlgSg(i) { const s = D.sangrias[i] || { valor: null, hora: '' }, d = $('#dlg'); d.innerHTML = `<form method="dialog"><h3>${i < 0 ? 'Incluir' : 'Editar'} sangria</h3><div class="g2"><label class="f">Valor<input id="s_v" inputmode="decimal" value="${s.valor == null ? '' : fN(s.valor)}"></label><label class="f">Hora<input type="time" id="s_h" value="${h(s.hora || '')}"></label></div><div class="row"><button class="btn grow" value="ok">Salvar</button>${i >= 0 ? '<button class="btn danger" value="del">Tirar</button>' : ''}<button class="btn alt" value="x">Cancelar</button></div></form>`; d.showModal();
  $('form', d).onsubmit = ev => { const q = ev.submitter ? ev.submitter.value : 'ok'; if (q === 'x') return; if (q === 'del') { D.sangrias.splice(i, 1); D.despesas.forEach(x => { if (x.sangria === i) x.sangria = null; else if (x.sangria > i) x.sangria--; }); } else { const v = pBR($('#s_v').value); if (!v) { ev.preventDefault(); toast('Digite o valor'); return; } const n = { ...s, valor: v, hora: $('#s_h').value, visto: true }; if (i < 0) D.sangrias.push(n); else D.sangrias[i] = n; } salva(); pinta(); }; }

/* ---------- 4. cheques e ajustes ---------- */
function pOutros() {
  $('#tela').innerHTML = `<h2>Cheques e ajustes</h2><p class="lead">Só se teve no seu turno. Se não teve, é só continuar.</p>
   <div class="card"><h3>Cheques</h3><p class="small muted">A foto não é obrigatória, mas já vai pronta como anexo.</p>${D.cheques.map((x, i) => `<div class="item"><div class="row"><div class="grow"><b>${x.prazo ? 'A prazo' : 'À vista'}</b>${x.valor ? ' · ' + fR(x.valor) : ''}${x.bom_para ? `<div class="small muted">Bom para ${dBR(x.bom_para)}</div>` : ''}</div><button class="btn sm alt" data-ce="${i}">Editar</button></div>${x.fotos.length ? `<div class="fotos" style="margin:8px 0 0">${x.fotos.map(f => fig(f)).join('')}</div>` : ''}</div>`).join('')}<button class="btn" id="bCh">+ Cheque</button></div>
   <div class="card"><h3>Ajustes para o gerente fazer</h3><p class="small muted">Valor errado, venda na forma errada, sangria esquecida. Escreva ou grave um áudio.</p>${D.ajustes.map((x, i) => `<div class="item"><div class="row"><div class="grow"><b>${h((TIPOS_AJ.find(t => t[0] === x.tipo) || TIPOS_AJ[4])[1])}</b><div class="small">${h(x.texto || '')}</div></div><button class="btn sm alt" data-ae="${i}">Editar</button></div>${x.audio ? `<audio controls data-f="${h(JSON.stringify(x.audio))}" style="width:100%;margin-top:8px"></audio>` : ''}${x.fotos.length ? `<div class="fotos" style="margin:8px 0 0">${x.fotos.map(f => fig(f)).join('')}</div>` : ''}</div>`).join('')}<button class="btn" id="bAj">+ Ajuste</button></div>`;
  $('#bCh').onclick = () => dlgItem('cheques', -1); $('#bAj').onclick = () => dlgItem('ajustes', -1); $$('[data-ce]').forEach(b => b.onclick = () => dlgItem('cheques', +b.dataset.ce)); $$('[data-ae]').forEach(b => b.onclick = () => dlgItem('ajustes', +b.dataset.ae));
}
/* janela única de despesa, cheque e ajuste */
function dlgItem(col, i) {
  const X = i >= 0 ? JSON.parse(JSON.stringify(D[col][i])) : { id: uid(), fotos: [], ...(col === 'despesas' ? { valor: null, descricao: '', sangria: null, data: D.data || hoje() } : col === 'cheques' ? { prazo: false, valor: null, bom_para: '' } : { tipo: 'SANGRIA', texto: '', de: null, para: null, valor: null, venda: '', audio: null }) };
  const d = $('#dlg'), tit = { despesas: 'despesa', cheques: 'cheque', ajustes: 'ajuste' }[col]; let G = null;
  const colhe = () => { const g = id => $('#' + id); if (g('i_v')) X.valor = pBR(g('i_v').value); if (g('i_d')) X.descricao = g('i_d').value.trim(); if (g('i_s')) X.sangria = g('i_s').value === '' ? null : +g('i_s').value; if (g('i_b')) X.bom_para = g('i_b').value; if (g('i_t')) X.tipo = g('i_t').value; if (g('i_x')) X.texto = g('i_x').value.trim(); if (g('i_de')) X.de = pBR(g('i_de').value); if (g('i_pa')) X.para = pBR(g('i_pa').value); if (g('i_ve')) X.venda = g('i_ve').value.trim(); if (g('i_fd')) X.forma_de = g('i_fd').value; if (g('i_fp')) X.forma_para = g('i_fp').value; };
  const val = (id, rot, v) => `<label class="f">${rot}<input id="${id}" inputmode="decimal" value="${v == null ? '' : fN(v)}"></label>`;
  const sel = (id, rot, v) => `<label class="f">${rot}<select id="${id}"><option value="">Escolher</option>${[...new Set(LEITOR.FORMAS.map(x => x[1]))].sort().map(n => `<option ${n === v ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
  const pinta1 = () => {
    let c = ''; if (col === 'despesas') c = `${val('i_v', 'Valor', X.valor)}<label class="f">O que foi? (se souber)<input id="i_d" value="${h(X.descricao)}" placeholder="ex.: água mineral"></label>${D.sangrias.length ? `<label class="f">Saiu de qual sangria?<select id="i_s"><option value="">Não sei / nenhuma</option>${D.sangrias.map((s, k) => `<option value="${k}" ${X.sangria === k ? 'selected' : ''}>${fR(s.valor || 0)} às ${h(s.hora || '–')}</option>`).join('')}</select></label>` : ''}`;
    if (col === 'cheques') c = `<div class="seg"><button type="button" data-pz="0" aria-pressed="${!X.prazo}">À vista</button><button type="button" data-pz="1" aria-pressed="${!!X.prazo}">A prazo</button></div><div class="g2">${val('i_v', 'Valor', X.valor)}${X.prazo ? `<label class="f">Bom para<input type="date" id="i_b" value="${h(X.bom_para)}"></label>` : ''}</div>`;
    if (col === 'ajustes') c = `<label class="f">O que aconteceu?<select id="i_t">${TIPOS_AJ.map(([k, n]) => `<option value="${k}" ${k === X.tipo ? 'selected' : ''}>${n}</option>`).join('')}</select></label><div class="g2">${X.tipo === 'SANGRIA' ? val('i_de', 'Está lançado', X.de) + val('i_pa', 'O certo é', X.para) : X.tipo === 'TELA' ? `<label class="f">Nº da venda<input id="i_ve" inputmode="numeric" value="${h(X.venda)}"></label>${val('i_v', 'Valor', X.valor)}${sel('i_fd', 'Está em', X.forma_de)}${sel('i_fp', 'O certo é', X.forma_para)}` : X.tipo === 'OUTRO' ? '' : val('i_v', 'Valor', X.valor)}</div><label class="f">Explique<textarea id="i_x" placeholder="Escreva aqui ou grave um áudio">${h(X.texto)}</textarea></label>
      <div class="grava">${X.audio && !G ? `<audio controls data-f="${h(JSON.stringify(X.audio))}"></audio><button type="button" class="btn sm danger" id="aX">Apagar</button>` : `<button type="button" class="btn ${G ? 'rec' : 'alt'}" id="aG">${G ? '⏹ Parar <span id="aT">0:00</span>' : '🎙 Gravar áudio'}</button>`}</div>`;
    d.innerHTML = `<form method="dialog"><h3>${i < 0 ? 'Incluir' : 'Editar'} ${tit}</h3>${X.fotos.length ? `<div class="fotos">${X.fotos.map((f, k) => fig(f, `type="button" data-rf="${k}"`)).join('')}</div>` : ''}${c}${G ? '' : botoesFoto('item', col === 'despesas' ? 'Foto do recibo' : col === 'cheques' ? 'Foto do cheque' : 'Foto')}<div class="row" style="margin-top:14px"><button class="btn orange grow" value="ok">Salvar</button>${i >= 0 ? '<button class="btn danger" value="del">Tirar</button>' : ''}<button class="btn alt" value="x">Cancelar</button></div></form>`;
    $$('[data-foto="item"]', d).forEach(q => q.onchange = async () => { colhe(); const fs = [...q.files]; await addFotos(X.fotos, fs); pinta1(); }); $$('[data-rf]', d).forEach(b => b.onclick = () => { colhe(); X.fotos.splice(+b.dataset.rf, 1); pinta1(); });
    $$('[data-pz]', d).forEach(b => b.onclick = () => { colhe(); X.prazo = b.dataset.pz === '1'; pinta1(); }); if ($('#i_t')) $('#i_t').onchange = () => { colhe(); pinta1(); };
    if ($('#aG')) $('#aG').onclick = async () => { colhe(); if (G) { G.stop(); return; } try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const m = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)); const g = new MediaRecorder(st, m ? { mimeType: m, audioBitsPerSecond: 32000 } : {}); const P = [], t0 = Date.now(); G = g; g.ondataavailable = e => P.push(e.data); const tk = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000), e = $('#aT'); if (e) e.textContent = Math.floor(s / 60) + ':' + pad(s % 60); if (s >= 180) g.stop(); }, 500);
        g.onstop = async () => { clearInterval(tk); st.getTracks().forEach(t => t.stop()); const cancel = g.cancelado; if (d.open) colhe(); G = null; if (cancel) return; X.audio = { k: await guardaBlob(new Blob(P, { type: (g.mimeType || 'audio/webm').split(';')[0] })), seg: Math.round((Date.now() - t0) / 1000) }; if (g.depois) g.depois(); else pinta1(); }; g.start(); pinta1(); } catch (e) { toast('Libere o microfone para este site e tente de novo.'); } };
    if ($('#aX')) $('#aX').onclick = () => { colhe(); X.audio = null; pinta1(); }; poeFotos();
    $('form', d).onsubmit = ev => { const q = ev.submitter ? ev.submitter.value : 'ok'; if (q === 'x') { if (G) { G.cancelado = true; G.stop(); } return; } if (q === 'del') { D[col].splice(i, 1); salva(); pinta(); return; }
      ev.preventDefault(); colhe(); const fim = () => { if (col === 'despesas' && !X.valor) { toast('Digite o valor da despesa'); pinta1(); return; } if (col === 'ajustes' && !X.texto && !X.audio && X.de == null && !X.valor) { toast('Escreva ou grave o que precisa ajustar'); pinta1(); return; } if (col === 'cheques' && !X.valor && !X.fotos.length) { toast('Digite o valor ou tire a foto'); pinta1(); return; } if (i < 0) D[col].push(X); else D[col][i] = X; salva(); d.close(); pinta(); };
      if (G) { G.depois = fim; G.stop(); } else fim(); };
  };
  d.oncancel = () => { if (G) { G.cancelado = true; G.stop(); } }; pinta1(); d.showModal();
}

/* ---------- 5. enviar ---------- */
let ENVIANDO = false;
function pendencias() { const p = []; const fc = faltaCampo(); if (fc.length) p.push([0, 'Falta preencher: ' + fc.join(', '), 1]); else if (!contaFecha(D.val)) p.push([0, 'A conta do dinheiro não fecha com a fita']);
  for (const f of D.formas) { const e = estado(f); if (e.c === 'bad') p.push([1, `${rot(f)}: ${e.t.toLowerCase().replace('r$', 'R$')}`]); else if (!e.c && precisa(f)) p.push([1, `${rot(f)}: ainda não somada`]); } for (const o of D.opnf) if (o.contei !== o.qtd) p.push([1, `${o.nome}: ${o.contei == null ? 'não contada' : `contou ${o.contei}, a fita mostra ${o.qtd}`}`]);
  const nv = D.sangrias.filter(s => !s.visto).length; if (nv) p.push([2, `${nv} sangria(s) sem marcar`]); const t = r2(D.sangrias.reduce((s, x) => s + (x.valor || 0), 0)); if (D.val.sangrias != null && Math.abs(t - D.val.sangrias) > 0.004) p.push([2, 'As sangrias não somam o total da fita']); return p; }
function pEnviar() {
  const v = D.val, sf = v.sf, P = pendencias(), nome = PESSOA.nome || '';
  $('#tela').innerHTML = `<div class="rosto"><span class="e" role="img" aria-label="${sf < 0 ? 'Pensativo' : 'Sorrindo'}">${cara(sf)}</span><div class="q ${sf < 0 ? 'falta' : 'sobra'}">${sf == null ? '' : sf === 0 ? 'Fechou certinho' : quanto(sf) + ' ' + fR(sf)}</div>${sf <= -1 ? '<p class="muted" style="margin:6px 0 0">Vale conferir de novo sangria por sangria e as formas abaixo.</p>' : ''}</div>
   <div class="card" style="margin-top:12px">${P.length ? `<h3>Antes de enviar, veja</h3>${P.map(([s, t]) => `<div class="li"><span class="grow">${h(t)}</span><button class="btn sm alt" data-ir="${s}">Ver</button></div>`).join('')}` : '<div class="aviso ok" style="margin:0">Tudo conferido.</div>'}</div>
   <div class="card"><h3>Resumo</h3><table class="conta">${[['Suprimento', v.suprimento], ['Dinheiro de venda', v.dinheiro], ['Trocos', -v.trocos], ['Sangrias', -v.sangrias], ['Líquido', v.liquido], ['Dinheiro informado', v.informado]].map(([a, b]) => `<tr><td>${a}</td><td>${b < 0 ? '− ' : ''}${fN(Math.abs(b || 0))}</td></tr>`).join('')}<tr class="t"><td>${quanto(sf) || 'Resultado'}</td><td class="${sf < 0 ? 'neg' : 'pos'}">${fN(Math.abs(sf || 0))}</td></tr></table>
   <p class="small muted" style="margin:10px 0 0">${D.formas.length} formas · ${D.sangrias.length} sangrias · despesas: ${D.despesas.length} · cheques: ${D.cheques.length} · ajustes: ${D.ajustes.length}</p></div>
   <div class="card"><label class="f">Recado para o gerente (se quiser)<textarea id="e_o">${h(D.obs)}</textarea></label><label class="li" style="cursor:pointer"><input type="checkbox" id="e_c" ${D.assina ? 'checked' : ''}><span class="grow"><b>${h(nome)}</b><br><span class="small muted">Conferi este fechamento e os valores estão certos com os papéis que vou entregar.</span></span></label></div>
   <div id="e_p"></div>`;
  $$('[data-ir]').forEach(b => b.onclick = () => ir(+b.dataset.ir)); $('#e_o').onchange = e => { D.obs = e.target.value.trim(); salva(); }; $('#e_c').onchange = e => { D.assina = e.target.checked; salva(); };
}
async function enviar() {
  if (ENVIANDO) return; D.obs = $('#e_o').value.trim(); const P = pendencias(); if (P.some(p => p[2])) { toast(P[0][1]); return; } if (!D.assina) { toast('Marque que você conferiu para assinar'); $('#e_c').focus(); return; }
  const b = $('#bEnvia'); if (P.length && !b.dataset.c1) { b.dataset.c1 = 1; b.textContent = `Enviar mesmo com ${P.length} pendência${P.length > 1 ? 's' : ''}`; return; }
  ENVIANDO = true; b.disabled = true; const diz = t => { $('#e_p').innerHTML = `<div class="aviso info lendo"><span>${h(t)}</span></div>`; $('#e_p').scrollIntoView({ block: 'center' }); };
  try { const F = todasFotos(D).filter(f => !f.asset); for (const [i, f] of F.entries()) { diz(`Enviando arquivo ${i + 1} de ${F.length}…`); const bl = await op('blob', 'readonly', s => s.get(f.k)); if (!bl) throw new Error('Uma foto sumiu do aparelho. Tire de novo antes de enviar.'); const j = await api('pdvArquivo', { nome: `PDV ${D.data} turno ${D.cod} ${f.k}`, mime: bl.type, b64: await b64(bl) }); f.asset = j.id; f.mime = bl.type; salva(); }
    diz('Gravando o fechamento…'); const L = f => ({ asset: f.asset, mime: f.mime, ...(f.seg ? { seg: f.seg } : {}) });
    const mudou = VAL.filter(([k]) => D.lido[k] != null && D.lido[k] !== D.val[k]).map(([k, n]) => ({ campo: n, foto: D.lido[k], digitado: D.val[k] })); D.formas.forEach(f => { if (f.lido != null && f.lido !== f.total) mudou.push({ campo: f.nome, foto: f.lido, digitado: f.total }); });
    const doc = { data: D.data, cod: D.cod, caixa: D.caixa, turno: D.turno, abertura: D.abertura, fechamento: D.fechamento, nomeFita: D.nomeFita, val: D.val, lido: D.lido, mudou, supOk: !!D.supOk, sangrias: D.sangrias.map(s => ({ hora: s.hora, valor: s.valor, visto: !!s.visto, ok: true })), opnf: D.opnf, formas: D.formas.map(f => ({ cod: f.cod, nome: f.nome, qtd: f.qtd, total: f.total, itens: f.itens, papel: !!f.papel, nova: !!f.nova, origem: f.origem || '', ok: true, precisa: precisa(f), st: estado(f).c, dif: f.itens.length ? r2(soma(f) - f.total) : null })),
      despesas: D.despesas.map(x => ({ ...x, fotos: x.fotos.map(L) })), cheques: D.cheques.map(x => ({ ...x, fotos: x.fotos.map(L) })), ajustes: D.ajustes.map(x => ({ ...x, fotos: x.fotos.map(L), audio: x.audio ? L(x.audio) : null })), fotos: D.fotos.map(L), obs: D.obs };
    await api('pdvEnviar', { doc, corrige: D.corrige || '' }); await apagaRasc(D); const sf = D.val.sf; await atualiza(); D = null; await lerRasc(); telaInicio(); moldura(); window.scrollTo(0, 0); toast(sf < 0 ? 'Enviado. Entregue os papéis ao gerente.' : 'Enviado! Bom descanso 😄');
  } catch (e) { $('#e_p').innerHTML = `<div class="aviso bad">${h(e.message || 'Não consegui enviar.')} ${e.off ? 'Toque em enviar de novo quando a internet voltar.' : ''}</div>`; b.disabled = false; b.textContent = 'Tentar enviar de novo'; b.dataset.c1 = 1; }
  ENVIANDO = false;
}

/* ---------- começo ---------- */
async function atualiza() { const j = await api('pdvLista'); OFF = ''; ENVIADOS = j.lista || []; PESSOA = { ...PESSOA, ...(j.pessoa || {}) }; if (j.cfg) { LEITOR.aprender(Object.entries(j.cfg.formas || {})); CFG = { def: j.cfg.def || {}, formas: j.cfg.formas || {}, tol: j.cfg.tol > 0 ? +j.cfg.tol : 1 }; LEITOR.aprender(Object.keys(CFG.def).filter(n => CFG.def[n].m !== 'igual')); try { localStorage.setItem('pdv-cfg', JSON.stringify(CFG)); } catch (e) { } } }
(async () => {
  $('#bApps').onclick = () => LU.menuApps(); LU.config({ app: 'pdvfechamento', nome: 'PDV Fechamento', servidor: C.API_URL, aoSair: () => { }, aoMudar: () => location.reload() });
  const s = LU.sessao() || await LU.entrar(); if (!s) { $('#tela').innerHTML = '<div class="aviso">Entre com o seu código para usar o app.</div>'; return; } PESSOA = (LU.sessao() || s).pessoa || {};
  try { const c = JSON.parse(localStorage.getItem('pdv-cfg') || 'null'); if (c && c.def) { CFG = c; LEITOR.aprender(Object.entries(c.formas || {})); LEITOR.aprender(Object.keys(c.def).filter(n => c.def[n].m !== 'igual')); } } catch (e) { }
  await lerRasc(); telaInicio(); moldura();
  try { await atualiza(); if (!D) telaInicio(); } catch (e) { if (e.cod === 'SEM_ACESSO') { $('#tela').innerHTML = `<div class="aviso bad">${h(e.message)}</div><button class="btn alt" onclick="LU.menuApps()">Outros apps</button>`; return; } OFF = e.message; if (!D) telaInicio(); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
