/* Subir fechamento 1.1.0 (26/12/2026) – no computador do caixa: PDF, foto, ZIP ou RAR do fechamento do B2Click.
 * O app lê o arquivo aqui mesmo, reconhece de quem é o turno e deixa disponível só para essa pessoa no PDV Fechamento. Pode imprimir e vigiar uma pasta. */
(() => {
const C = self.APP_CONFIG || {}, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dBR = i => i ? i.slice(8, 10) + '/' + i.slice(5, 7) + '/' + i.slice(0, 4) : '';
const DE = (new URLSearchParams(location.search).get('de') || 'link').slice(0, 10);
function toast(m) { const t = $('#toast'); t.textContent = m; try { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch (e) { } t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 4200); }
let P = Object.assign({ auto: false, formato: '80mm', imp80: '', impA4: '' }, (() => { try { return JSON.parse(localStorage.getItem('pdv-subir') || '{}'); } catch (e) { return {}; } })());
const guarda = () => { try { localStorage.setItem('pdv-subir', JSON.stringify(P)); } catch (e) { } };
let FL = {}, AG = null, REG = [], PASTA = null, tkP = null;
async function api(acao, dados) { const s = LU.sessao(); if (!s) throw new Error('Entre com o seu código.'); let j; try { j = await (await fetch(C.API_URL, { method: 'POST', body: JSON.stringify({ action: acao, tok: s.tok, ...dados }) })).json(); } catch (e) { throw new Error('Sem internet ou o servidor não respondeu. Tente de novo.'); } if (j.erro === 'SESSAO') { await LU.expirou(); location.reload(); } return j; }

/* ---------- tela ---------- */
function pinta() {
  $('#tela').innerHTML = `<h2>Suba o PDF do fechamento</h2><p class="lead">O app reconhece de quem é o caixa. O fechamento aparece só no PDV Fechamento dessa pessoa.</p>
   <label id="solta"><span style="font-size:44px;line-height:1" aria-hidden="true">📄</span><b>Escolher ou arrastar o arquivo</b><span>PDF, foto, ZIP ou RAR</span><input type="file" id="arq" accept="${ARQ.ACEITA}" multiple></label>
   <div class="card" id="regs" ${REG.length ? '' : 'hidden'}></div>
   ${FL.imprimir === false ? '' : `<div class="card"><h3>Impressão</h3>${AG ? `<label class="op"><input type="checkbox" id="oAuto" ${P.auto ? 'checked' : ''}> Imprimir sozinho depois de anexar</label><p class="small muted" style="margin:4px 0 0">${P.auto ? 'Ligado: assim que o arquivo for enviado, a fita já sai na impressora.' : 'Desligado: depois de anexar, clique em Imprimir.'} Fica guardado neste computador.</p>
     <div class="seg" style="margin-top:8px"><button data-fm="80mm" aria-pressed="${P.formato === '80mm'}">Térmica</button><button data-fm="A4" aria-pressed="${P.formato === 'A4'}">Folha A4</button></div>
     <label class="f">Impressora<select id="oImp"><option value="">Padrão do computador${AG.padrao ? ' (' + h(AG.padrao) + ')' : ''}</option>${(AG.impressoras || []).map(i => typeof i === 'string' ? i : i.nome || i.Name).filter(Boolean).map(n => `<option ${n === (P.formato === 'A4' ? P.impA4 : P.imp80) ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>` : `<p class="muted" style="margin:0 0 10px">O agente de impressão não respondeu neste computador. Dá para subir o arquivo normalmente; para imprimir por aqui, o agente do Banho precisa estar ligado.</p><button class="btn alt sm" id="oAg">Procurar de novo</button>`}</div>`}
   ${window.showDirectoryPicker && FL.pasta !== false ? `<div class="card"><h3>Pasta automática</h3>${PASTA ? `<div class="aviso ok">Vigiando a pasta <b>${h(PASTA.name)}</b>. Salve o PDF do fechamento nela e ele sobe sozinho${AG && P.auto ? ' e já imprime' : ''}. Deixe esta página aberta.</div><button class="btn alt sm" id="pX">Parar de vigiar</button>` : `<p class="small muted">Escolha a pasta onde você salva o PDF do B2Click. Com esta página aberta, o fechamento sobe sozinho quando for salvo lá.</p><button class="btn alt" id="pG">${P.pasta ? `Voltar a vigiar "${h(P.pasta)}"` : 'Escolher a pasta'}</button>`}</div>` : ''}`;
  const a = $('#arq'), z = $('#solta'); a.onchange = () => { const f = [...a.files]; a.value = ''; if (f.length) recebe(f); }; z.ondragover = e => { e.preventDefault(); z.classList.add('em'); }; z.ondragleave = () => z.classList.remove('em'); z.ondrop = e => { e.preventDefault(); z.classList.remove('em'); const f = [...e.dataTransfer.files]; if (f.length) recebe(f); };
  if ($('#oAuto')) $('#oAuto').onchange = e => { P.auto = e.target.checked; guarda(); pinta(); }; $$('[data-fm]').forEach(b => b.onclick = () => { P.formato = b.dataset.fm; guarda(); pinta(); }); if ($('#oImp')) $('#oImp').onchange = e => { P[P.formato === 'A4' ? 'impA4' : 'imp80'] = e.target.value; guarda(); };
  if ($('#oAg')) $('#oAg').onclick = async () => { AG = await ARQ.agente(); pinta(); if (!AG) toast('O agente não respondeu'); }; if ($('#pG')) $('#pG').onclick = escolhePasta; if ($('#pX')) $('#pX').onclick = () => { PASTA = null; clearTimeout(tkP); P.pasta = ''; guarda(); hdl('readwrite', s => s.delete('pasta')); pinta(); };
  desenha();
}
function desenha() {
  const b = $('#regs'); if (!b) return; b.hidden = !REG.length; b.innerHTML = `<h3>Nesta página</h3>${REG.map((r, i) => `<div class="reg"><span class="ic" aria-hidden="true">${r.st === 'ok' ? '✅' : r.st === 'erro' ? '⚠️' : '⏳'}</span><div class="grow"><b>${h(r.tit)}</b><div class="small ${r.st === 'erro' ? 'neg' : 'muted'}">${h(r.msg)}</div>${r.imp ? `<div class="small ${r.impErro ? 'neg' : 'pos'}">${h(r.imp)}</div>` : ''}</div>${r.precisa ? `<button class="btn sm orange" data-q="${i}">${r.precisa === 'QUEM' ? 'Escolher operador' : 'Completar'}</button>` : ''}${AG && r.arqs && r.arqs.length ? `<button class="btn sm alt" data-i="${i}">🖨 Imprimir</button>` : ''}</div>`).join('')}`;
  $$('[data-i]', b).forEach(x => x.onclick = () => imprime(REG[+x.dataset.i])); $$('[data-q]', b).forEach(x => x.onclick = () => completa(REG[+x.dataset.q]));
}
async function imprime(r) { r.imp = 'Imprimindo…'; r.impErro = false; desenha(); try { let onde = ''; for (const f of r.arqs) onde = (await ARQ.imprimir(f, P.formato, P.formato === 'A4' ? P.impA4 : P.imp80, FL.fitaIgual === false && FL.papelCurto !== false)).impressora || ''; r.imp = 'Impresso' + (onde ? ' em ' + onde : ''); } catch (e) { r.imp = 'Não imprimiu: ' + (e.message || 'erro'); r.impErro = true; } desenha(); }

/* ---------- ler e subir ---------- */
let fila = Promise.resolve();
const recebe = (fs, daPasta) => { fila = fila.then(() => trata(fs, daPasta)).catch(e => { console.error(e); toast(e.message || 'Não consegui ler o arquivo'); }); return fila; };
async function trata(fs, daPasta) {
  const { itens, ruins } = await ARQ.expandir(fs); if (ruins.length && !daPasta) toast(ruins.join(' · ')); if (!itens.length) return;
  const espera = daPasta ? null : { st: 'lendo', tit: itens.length > 1 ? itens.length + ' arquivos' : itens[0].name || 'Arquivo', msg: 'Lendo…', arqs: [] }; if (espera) { REG.unshift(espera); desenha(); }
  /* cada PDF é um fechamento; fotos seguidas são partes da mesma fita, até mudar o número do turno */
  const G = []; for (const f of itens) { const pdf = /pdf/i.test(f.type), diz = t => { if (espera) { espera.msg = t; desenha(); } }; let L = []; try { L = (pdf ? await LEITOR.lerPdf(f, diz) : [await LEITOR.ler(f, diz)]).filter(p => p.pistas >= 2); } catch (e) { console.error(e); }
    const cods = [...new Set(L.map(p => p.cab.cod).filter(Boolean))], u = G[G.length - 1]; if (u && !pdf && !u.pdf && (!cods.length || !u.cod || u.cod === cods[0])) { u.arqs.push(f); u.L.push(...L); u.cod = u.cod || cods[0]; } else G.push({ pdf, arqs: [f], L, cod: cods[0] || null }); }
  if (espera) REG.splice(REG.indexOf(espera), 1);
  for (const g of G) { if (!g.L.length) { if (!daPasta) { REG.unshift({ st: 'erro', tit: g.arqs[0].name || 'Arquivo', msg: 'Não reconheci como "Fechamento turno" do B2Click.', arqs: g.arqs }); desenha(); } continue; }
    const R = LEITOR.juntar(g.L), r = { st: 'lendo', tit: g.arqs[0].name || 'Fechamento', msg: 'Enviando…', arqs: g.arqs, doc: { data: R.cab.data || '', cod: R.cab.cod || null, caixa: R.cab.caixa ?? null, turno: R.cab.turno ?? null, abertura: R.cab.abertura || '', fechamento: R.cab.fechamento || '', nomeFita: R.cab.nome || '', val: R.val, duvida: R.duvida, sangrias: R.sangrias.map(s => ({ hora: s.hora, valor: s.valor, ok: s.ok, visto: false })), opnf: R.opnf.map(o => ({ cod: o.cod, nome: o.nome, qtd: o.qtd, valor: o.valor, contei: null })), formas: R.formas.map(f => ({ cod: f.cod, nome: f.nome, qtd: f.qtd, total: f.total, ok: f.ok, nova: f.nova })) } };
    if (daPasta && !r.doc.cod && !r.doc.nomeFita) continue; REG.unshift(r); desenha(); await sobe(r); }
}
async function sobe(r) {
  r.precisa = ''; try { if (!r.up) { const U = []; for (const [i, f] of r.arqs.entries()) { r.msg = `Enviando arquivo ${i + 1} de ${r.arqs.length}…`; desenha(); let b = f; if (!/pdf/i.test(f.type)) b = await reduz(f); const j = await api('pdvArquivo', { nome: 'PDV fechamento ' + (r.doc.data || '') + ' turno ' + (r.doc.cod || ''), mime: b.type || f.type, b64: await ARQ.b64(b) }); if (!j.ok) throw new Error(j.msg || j.erro); const hx = [...new Uint8Array(await crypto.subtle.digest('SHA-1', await f.arrayBuffer()))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join(''); U.push({ asset: j.id, mime: b.type || f.type, nome: f.name || '', h: hx }); } r.up = U; }
    const j = await api('pdvSubir', { doc: { ...r.doc, arquivos: r.up }, dono: r.dono || '', de: DE }); if (!j.ok) { if (j.erro === 'QUEM' || j.erro === 'TURNO') { r.precisa = j.erro; r.lista = j.lista || []; r.st = 'erro'; r.msg = j.msg; desenha(); return; } throw new Error(j.msg || j.erro); }
    r.st = 'ok'; r.tit = `${j.dono} · turno ${j.cod}`; r.msg = `${dBR(j.data)} · ${j.repetido ? 'este arquivo já tinha sido enviado' : j.junto ? 'arquivo juntado ao fechamento que já existia' : 'disponível só no app dessa pessoa'}`; r.doc = null; r.rep = !!j.repetido; } catch (e) { r.st = 'erro'; r.msg = e.message || 'Não consegui enviar.'; r.precisa = 'DE_NOVO'; } desenha();
  /* imprime sozinho só depois que o anexo deu certo; arquivo repetido não gasta papel de novo */
  if (r.st === 'ok' && P.auto && AG && FL.imprimir !== false) { if (r.rep) { r.imp = 'Já tinha sido enviado: não imprimi de novo. Se precisar, clique em Imprimir.'; desenha(); } else await imprime(r); }
}
async function reduz(f) { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.84)); }
function completa(r) {
  if (r.precisa === 'DE_NOVO') { r.st = 'lendo'; sobe(r); return; } const d = $('#dlg'), q = r.precisa === 'QUEM';
  d.innerHTML = `<form method="dialog"><h3>${q ? 'De quem é este fechamento?' : 'Complete olhando no papel'}</h3>${q ? `<label class="f">Operador<select id="k_o"><option value="">Escolher</option>${r.lista.map(o => `<option value="${h(o.codigo)}">${h(o.nome)}</option>`).join('')}</select></label>` : `<label class="f">Número do turno<input id="k_c" inputmode="numeric" value="${h(r.doc.cod || '')}" placeholder="ex.: 5185"></label><label class="f">Data de abertura<input type="date" id="k_d" value="${h(r.doc.data || '')}"></label>`}<div class="row"><button class="btn grow" value="ok">Continuar</button><button class="btn alt" value="x" formnovalidate>Cancelar</button></div></form>`; d.showModal();
  $('form', d).onsubmit = ev => { if (ev.submitter && ev.submitter.value !== 'ok') return; if (q) { const v = $('#k_o').value; if (!v) { ev.preventDefault(); toast('Escolha o operador'); return; } r.dono = v; } else { r.doc.cod = parseInt($('#k_c').value, 10) || null; r.doc.data = $('#k_d').value; if (!r.doc.cod || !r.doc.data) { ev.preventDefault(); toast('Preencha o número e a data'); return; } } r.st = 'lendo'; sobe(r); };
}

/* ---------- pasta automática (Chrome do computador) ---------- */
const hdl = (modo, f) => new Promise((ok, no) => { const r = indexedDB.open('pdv-subir', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('h', modo), q = f(t.objectStore('h')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }; });
let vistos = new Set(), tam = {}; try { vistos = new Set(JSON.parse(localStorage.getItem('pdv-vistos') || '[]')); } catch (e) { }
async function escolhePasta() { try { let g = P.pasta ? await hdl('readonly', s => s.get('pasta')) : null; if (g && await g.requestPermission({ mode: 'read' }) !== 'granted') g = null; if (!g) { g = await window.showDirectoryPicker({ mode: 'read' }); await hdl('readwrite', s => s.put(g, 'pasta')); } vigia(g); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui abrir a pasta'); } }
function vigia(g) { PASTA = g; P.pasta = g.name; guarda(); pinta(); clearTimeout(tkP); const ini = Date.now() - 15 * 60000;
  const olha = async () => { if (PASTA !== g) return; try { for await (const e of g.values()) { if (e.kind !== 'file' || !/\.(pdf|zip|rar|jpe?g|png)$/i.test(e.name)) continue; const f = await e.getFile(), k = `${e.name}|${f.size}|${f.lastModified}`; if (f.lastModified < ini || vistos.has(k) || !f.size) continue; if (tam[e.name] !== k) { tam[e.name] = k; continue; } vistos.add(k); try { localStorage.setItem('pdv-vistos', JSON.stringify([...vistos].slice(-300))); } catch (x) { } await recebe([f], true); } } catch (e) { console.error(e); PASTA = null; pinta(); toast('Perdi o acesso à pasta. Escolha de novo.'); return; } tkP = setTimeout(olha, 3000); }; olha(); }

(async () => {
  $('#bApps').onclick = () => LU.menuApps(); LU.config({ app: 'pdvfechamento', nome: 'Subir fechamento', servidor: C.API_URL, aoSair: () => { }, aoMudar: () => location.reload() });
  const s = LU.sessao() || await LU.entrar(); if (!s) { $('#tela').innerHTML = '<div class="aviso">Entre com o seu código para subir o fechamento.</div>'; return; }
  try { const j = await api('pdvLista'); if (!j.ok) { $('#tela').innerHTML = `<div class="aviso bad">${h(j.msg || j.erro)}</div>`; return; } FL = (j.cfg || {}).fl || {}; } catch (e) { toast(e.message); }
  pinta(); AG = FL.imprimir === false ? null : await ARQ.agente(); pinta(); if (window.showDirectoryPicker && P.pasta && FL.pasta !== false) { try { const g = await hdl('readonly', x => x.get('pasta')); if (g && await g.queryPermission({ mode: 'read' }) === 'granted') vigia(g); } catch (e) { } }
})();
})();
