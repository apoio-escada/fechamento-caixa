/* Foguetes da meta 1.0.0 (26/12/2026) – usado pelo PDV Fechamento e, se o gerente ligar, pelo painel do Banho.
 * Só lê a meta da própria pessoa (servidor do Fechamento, ação pdvMeta). Se algo falhar, não faz nada: quem carrega continua funcionando igual. */
(() => {
const BASE = new URL('.', document.currentScript ? document.currentScript.src : location.href).href;
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `.pfog{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none}
.pfog .f{position:absolute;left:50%;bottom:0;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,110%);animation:pfSobe 8s forwards;width:max-content;max-width:94vw}
.pfog .r{font-size:64px;line-height:1;transform:rotate(-45deg);filter:drop-shadow(0 4px 6px rgba(0,0,0,.35))}.pfog .c{font-size:32px;line-height:1;margin-top:-8px;transform:rotate(180deg);animation:pfCh .12s infinite alternate}
.pfog .t{margin-top:8px;background:linear-gradient(90deg,#0B4EA2,#1565C0);color:#fff;border:2px solid #fff;border-radius:14px;padding:9px 18px;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.3);font:800 min(25px,6.4vw)/1.15 "Barlow Condensed","Arial Narrow",Arial,sans-serif}.pfog .t small{display:block;font-size:.72em;font-weight:700;opacity:.95}
.pfog .m .t{background:linear-gradient(90deg,#0B7D2B,#13A84A)}.pfog .g{position:absolute;font-size:40px;opacity:0;animation:pfFo 1.6s ease-out infinite}
@keyframes pfSobe{0%{transform:translate(-50%,110%)}24%{transform:translate(-50%,-38vh)}62%{transform:translate(-50%,-42vh)}100%{transform:translate(-50%,-130vh)}}@keyframes pfCh{from{opacity:.75}to{opacity:1;margin-top:-4px}}@keyframes pfFo{0%{transform:scale(.2);opacity:0}35%{opacity:1}100%{transform:scale(1.35);opacity:0}}
@media (prefers-reduced-motion:reduce){.pfog .f{animation:none;transform:translate(-50%,-38vh)}.pfog .g,.pfog .c{animation:none;opacity:1}}`;
let fila = [], voando = null;
function sobe(L) { fila.push(...L); if (!voando) lanca(); }
function lanca() {
  const x = fila.shift(); if (!x) { voando = null; return; } if (!document.getElementById('pfCss')) { const s = document.createElement('style'); s.id = 'pfCss'; s.textContent = CSS; document.head.appendChild(s); }
  const d = document.createElement('div'); d.className = 'pfog'; d.setAttribute('role', 'status'); d.innerHTML = ['🎆', '✨', '🎉', '🎇', '✨', '🎆'].map((e, i) => `<span class="g" style="left:${6 + i * 16}%;bottom:${40 + (i * 53) % 130}px;animation-delay:${(i * .37) % 1.6}s" aria-hidden="true">${e}</span>`).join('') + `<div class="f ${x.mes ? 'm' : ''}"><span class="r" aria-hidden="true">🚀</span><span class="c" aria-hidden="true">🔥</span><span class="t"><small>${h(x.a)}</small>${h(x.b)}</span></div>`;
  try { d.popover = 'manual'; } catch (e) { } document.body.appendChild(d); try { d.showPopover(); } catch (e) { d.style.zIndex = 10001; } voando = d;
  const fim = () => { clearTimeout(tm); document.removeEventListener('pointerdown', para, true); d.remove(); lanca(); }, para = () => { fila = []; fim(); }, tm = setTimeout(fim, 8000); setTimeout(() => { if (voando === d) document.addEventListener('pointerdown', para, true); }, 400);
}
/** Metas batidas que ainda não subiram hoje neste aparelho. */
function novas(r, onde) {
  const k = 'pdv-fog-' + onde, hj = new Date().toLocaleDateString('sv-SE'); let g = {}; try { g = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { } if (g.d !== hj) g = { d: hj, v: {} };
  const L = [], nome = String(r.nome || '').split(' ')[0]; for (const [q, tx] of [['dia', 'bateu a meta do DIA'], ['mes', 'bateu a meta do MÊS']]) { const x = r[q]; if (!x) continue; const B = []; if (x.comb.m > 0 && x.comb.v >= x.comb.m) B.push(['comb', 'COMBUSTÍVEL']); x.itens.filter(i => i.g !== 'comb' && i.m > 0 && i.v >= i.m).forEach(i => B.push([i.id, i.nome.toUpperCase()]));
    const N = B.filter(([id]) => !g.v[r.cod + q + (q === 'dia' ? x.data : '') + id]); if (N.length) { N.forEach(([id]) => { g.v[r.cod + q + (q === 'dia' ? x.data : '') + id] = 1; }); L.push({ a: `${nome} ${tx}`, b: N.map(y => y[1]).join(' · '), mes: q === 'mes' }); } }
  try { localStorage.setItem(k, JSON.stringify(g)); } catch (e) { } return L;
}
/* ---------- painel do Banho ---------- */
let url = null; async function servidor() { if (!url) url = ((await (await fetch(BASE + '../config.js', { cache: 'no-cache' })).text()).match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/) || [])[0]; return url; }
/** O que o gerente deixou ligado para o Banho. Sem resposta = nada ligado. */
async function recursos() { try { return await (await fetch(await servidor() + '?acao=recursos')).json(); } catch (e) { return {}; } }
let tk = null;
async function banho(pega) {   // pega() devolve o token de quem está no painel, ou '' se ninguém
  clearInterval(tk); if (!(await recursos()).fogBanho) return; const ve = async () => { const tok = pega(); if (!tok || document.hidden) return; try { const r = await (await fetch(await servidor(), { method: 'POST', body: JSON.stringify({ action: 'pdvMeta', tok }) })).json(); if (r.ok && r.fl.fogBanho) sobe(novas(r, 'banho')); } catch (e) { } };
  ve(); tk = setInterval(ve, 180000);
}
window.FOGUETE = { base: BASE, sobe, novas, recursos, banho };
})();
