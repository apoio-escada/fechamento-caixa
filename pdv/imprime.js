/* Impressão da soma 1.0.0 (26/12/2026): mini impressora Bluetooth (BLE, ESC/POS, 58 mm), app RawBT no Android, ou agente impressor do computador. */
(() => {
const COL = 32, K = 'pdv-impressora';
const asc = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '');
const lr = (a, b) => { a = asc(a); b = asc(b); return a.slice(0, Math.max(0, COL - b.length - 1)).padEnd(COL - b.length) + b; };
const meio = s => { s = asc(s).slice(0, COL); return ' '.repeat(Math.floor((COL - s.length) / 2)) + s; };
let P = { tipo: '', imp: '' }; try { P = Object.assign(P, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) { }
const guarda = () => { try { localStorage.setItem(K, JSON.stringify(P)); } catch (e) { } };
/* serviços usados pelas mini impressoras BLE mais comuns */
const SV = ['000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', '0000fff0-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '6e400001-b5a3-f393-e0a9-e50e24dcca9e'];
let dev = null, car = null;
function escpos(L) { const o = [27, 64]; for (const l of L) { const t = typeof l === 'string' ? { t: l } : l; if (t.b) o.push(27, 69, 1); if (t.g) o.push(29, 33, 1); for (const c of asc(t.t)) o.push(c.charCodeAt(0)); o.push(10); if (t.g) o.push(29, 33, 0); if (t.b) o.push(27, 69, 0); } o.push(10, 10, 10); return new Uint8Array(o); }
async function conecta(novo) {
  if (!navigator.bluetooth) throw new Error('Este navegador não imprime por Bluetooth. Use o Chrome no Android ou no computador.');
  if (car && dev && dev.gatt.connected && !novo) return; car = null;
  if (novo || !dev) { dev = null; if (!novo && navigator.bluetooth.getDevices) { try { const l = await navigator.bluetooth.getDevices(); dev = l.find(d => d.name === P.imp) || null; } catch (e) { } } if (!dev) dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SV }); }
  const g = await dev.gatt.connect(); for (const s of await g.getPrimaryServices()) for (const c of await s.getCharacteristics()) if ((c.properties.write || c.properties.writeWithoutResponse) && !car) car = c;
  if (!car) { dev.gatt.disconnect(); dev = null; throw new Error('Esse aparelho não aceitou impressão. Escolha a impressora na lista.'); } P.imp = dev.name || 'Bluetooth'; guarda();
}
async function bt(L) { await conecta(); const d = escpos(L); for (let i = 0; i < d.length; i += 100) { const p = d.slice(i, i + 100); if (car.properties.write) await car.writeValueWithResponse(p); else { await car.writeValueWithoutResponse(p); await new Promise(r => setTimeout(r, 25)); } } }
function rawbt(L) { let s = ''; for (const b of escpos(L)) s += String.fromCharCode(b); location.href = 'intent:base64,' + btoa(s) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;'; }
async function agente(L) { const W = 576, fs = 28, lh = 36, c = document.createElement('canvas'), H = L.reduce((t, l) => t + (l.g ? lh * 1.7 : lh), 40); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.textBaseline = 'top'; let y = 12; for (const l of L) { const t = typeof l === 'string' ? { t: l } : l; x.font = `${t.b ? '700 ' : ''}${t.g ? fs * 1.45 : fs}px "Courier New",monospace`; x.fillText(asc(t.t), 8, y, W - 16); y += t.g ? lh * 1.7 : lh; }
  const bl = await new Promise(r => c.toBlob(r, 'image/png')); const r = await (await fetch('http://127.0.0.1:17890/imprimir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: 'FECHAMENTO', titulo: 'Soma do caixa', formato: '80mm', impressora: P.imp || '', png: await ARQ.b64(bl) }) })).json(); if (!r.ok) throw new Error(r.erro || 'A impressora não respondeu.'); }
/** Escolha da impressora deste aparelho. Resolve true quando ficou pronta. */
async function escolhe(dlg, h) {
  const ag = await ARQ.agente(), and = /Android/i.test(navigator.userAgent); return new Promise(ok => {
    const imps = ag ? (ag.impressoras || []).map(i => typeof i === 'string' ? i : i.nome || i.Name).filter(Boolean) : [];
    dlg.innerHTML = `<form method="dialog"><h3>Onde imprimir</h3><p class="small muted">Vale só para este aparelho.</p>${navigator.bluetooth ? `<button class="btn larga" type="button" data-t="bt" style="margin-bottom:8px">Mini impressora Bluetooth</button>` : ''}${and ? '<button class="btn alt larga" type="button" data-t="rawbt" style="margin-bottom:8px">Pelo app RawBT (Android)</button>' : ''}${imps.map(n => `<button class="btn alt larga" type="button" data-t="agente" data-n="${h(n)}" style="margin-bottom:8px">🖨 ${h(n)}</button>`).join('')}${!navigator.bluetooth && !and && !imps.length ? '<div class="aviso">Nenhuma impressora disponível aqui. No computador, ligue o agente impressor. No celular, use o Chrome do Android.</div>' : ''}<button class="btn alt" value="x">Cancelar</button></form>`;
    let feito = false; dlg.addEventListener('close', () => ok(feito), { once: true });
    dlg.querySelectorAll('[data-t]').forEach(b => b.onclick = async () => { b.disabled = true; try { if (b.dataset.t === 'bt') await conecta(true); P.tipo = b.dataset.t; if (b.dataset.t !== 'bt') P.imp = b.dataset.n || ''; guarda(); feito = true; dlg.close(); } catch (e) { b.disabled = false; if (e.name !== 'NotFoundError') b.textContent = e.message; } }); dlg.showModal(); });
}
async function imprime(L) { if (P.tipo === 'bt') await bt(L); else if (P.tipo === 'rawbt') rawbt(L); else await agente(L); }
window.CUPOM = { imprime, escolhe, lr, meio, linha: '-'.repeat(COL), /* no computador, sem escolha feita, já usa a térmica do agente */
  pronta: async () => { if (P.tipo) return true; const ag = await ARQ.agente(); if (!ag) return false; const l = (ag.impressoras || []).map(i => typeof i === 'string' ? i : i.nome || i.Name).filter(Boolean), t = l.find(n => /t[ée]rmic|thermal|epson.*tm|tm-?t|bematech|elgin|daruma|sweda|mp-?\d{4}|pos-?\d{2}|80 ?mm|58 ?mm|receipt|cupom|tanca|diebold|gertec|jetway|control ?id/i.test(n)); if (!t) return false; P.tipo = 'agente'; P.imp = t; guarda(); return true; }, nome: () => P.tipo === 'rawbt' ? 'RawBT' : P.imp, escpos };
})();
