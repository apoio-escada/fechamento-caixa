/* Fechamento de Caixa – campos de valor com calculadora (1.1.0 · 12/12/2026)
 * Vale para todo campo de valor do app (inputmode="decimal"), inclusive os que aparecem em janelas.
 * - Digite contas direto no campo: "=100+100" ou "100+100" → Enter → 200,00.
 * - Clique no campo de novo para editar; digite "+10" no fim e Enter: soma ao valor que já estava.
 * - Botão 🧮 ao lado do campo abre a calculadora; o teclado do computador também digita nela.
 */
(function () {
  const ehValor = el => el && el.tagName === 'INPUT' && el.inputMode === 'decimal' && !el.readOnly && !el.disabled;
  const fmt = n => (Math.round(n * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* número no jeito brasileiro: 1.234,56 · 1234,56 · 1234.56 · 1.234 */
  function numero(t) {
    if (t.includes(',')) return parseFloat(t.replace(/\./g, '').replace(',', '.'));
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseFloat(t.replace(/\./g, ''));
    return parseFloat(t);
  }
  /* conta segura (sem eval): + − × ÷ e parênteses */
  function avaliar(expr) {
    let s = String(expr || '').trim().replace(/^=/, '').replace(/R\$/gi, '').replace(/\s+/g, '')
      .replace(/[×xX*]/g, '*').replace(/[÷:]/g, '/').replace(/[–−]/g, '-');
    if (!s) return null;
    const tk = []; const re = /(\d[\d.,]*)|([+\-*/()])/y; let m;
    while (re.lastIndex < s.length) { m = re.exec(s); if (!m) return null; tk.push(m[1] != null ? { n: numero(m[1]) } : { o: m[2] }); }
    let i = 0;
    const prim = () => { const t = tk[i++]; if (!t) throw 0; if (t.n != null) { if (isNaN(t.n)) throw 0; return t.n; }
      if (t.o === '(') { const v = soma(); if (!tk[i] || tk[i++].o !== ')') throw 0; return v; }
      if (t.o === '-') return -prim(); if (t.o === '+') return prim(); throw 0; };
    const mult = () => { let v = prim(); while (tk[i] && (tk[i].o === '*' || tk[i].o === '/')) { const o = tk[i++].o, b = prim(); v = o === '*' ? v * b : v / b; } return v; };
    const soma = () => { let v = mult(); while (tk[i] && (tk[i].o === '+' || tk[i].o === '-')) { const o = tk[i++].o, b = mult(); v = o === '+' ? v + b : v - b; } return v; };
    try { const v = soma(); if (i !== tk.length || !isFinite(v)) return null; return Math.round(v * 100) / 100; } catch (e) { return null; }
  }
  const temConta = v => /^\s*=/.test(v) || /\d\s*[+\-*/×÷x]\s*[\d(]/i.test(v) || /^\s*[+*/×÷]/.test(v);
  function aplicar(el, expr) {
    if (/.=/.test(expr)) expr = expr.slice(expr.lastIndexOf('=') + 1);   // "200,00=50+50": vale a conta depois do =
    const v = avaliar(expr);
    if (v == null) { el.classList.add('err'); return false; }
    el.classList.remove('err');
    el.value = fmt(v);
    el.title = /[+\-*/×÷]/.test(String(expr).replace(/^\s*-/, '')) ? 'Conta: ' + String(expr).replace(/^=/, '') : '';
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  window.FC_CALC = { avaliar, fmt };

  /* digitação direto no campo */
  document.addEventListener('keydown', ev => {
    const el = ev.target; if (!ehValor(el) || calc.aberta) return;
    if (ev.key === 'Enter') {
      ev.preventDefault();                       // Enter faz a conta (não envia o formulário)
      let v = el.value; if (/^\s*[+*/×÷]/.test(v)) v = (el.dataset.ant || '0') + v;
      if (v.trim()) aplicar(el, v);
    }
  }, true);
  document.addEventListener('focusin', ev => {
    const el = ev.target; if (!ehValor(el)) return;
    el.dataset.ant = el.value;
    if (/^\s*-?0+([.,]0+)?\s*$/.test(el.value)) el.value = '';   // campo zerado: já começa limpo
    setTimeout(() => { try { const n = el.value.length; el.setSelectionRange(n, n); } catch (e) { } }, 0);   // cursor no fim: dá para digitar "+10"
    mostraBotao(el);
  });
  document.addEventListener('focusout', ev => {
    const el = ev.target; if (!ehValor(el) || calc.aberta) return;
    let v = el.value; if (/^\s*[+*/×÷]/.test(v)) v = (el.dataset.ant || '0') + v;
    if (temConta(v)) aplicar(el, v);
    setTimeout(() => { if (!calc.aberta && !ehValor(document.activeElement)) escondeBotao(); }, 150);
  });

  /* botão 🧮 que aparece no campo em foco */
  const bt = document.createElement('button');
  bt.type = 'button'; bt.textContent = '🧮'; bt.title = 'Calculadora'; bt.setAttribute('aria-label', 'Abrir calculadora');
  bt.style.cssText = 'position:fixed;z-index:60;display:none;border:1px solid var(--line,#ccc);background:var(--card,#fff);border-radius:8px;width:36px;height:34px;font-size:18px;cursor:pointer;padding:0;box-shadow:0 1px 4px rgba(0,0,0,.15)';
  let alvo = null;
  const hospeda = (el, n) => { const h = (el && el.closest('dialog[open]')) || document.body; if (n.parentNode !== h) h.appendChild(n); };
  function mostraBotao(el) {
    alvo = el; hospeda(el, bt); const r = el.getBoundingClientRect(); if (!r.width) return;
    bt.style.top = (r.top + (r.height - 34) / 2) + 'px'; bt.style.left = (r.right - 40) + 'px'; bt.style.display = 'block';
  }
  function escondeBotao() { bt.style.display = 'none'; }
  window.addEventListener('scroll', () => { if (alvo && document.activeElement === alvo) mostraBotao(alvo); else if (!calc.aberta) escondeBotao(); }, true);
  window.addEventListener('resize', () => { if (alvo && document.activeElement === alvo) mostraBotao(alvo); });
  bt.addEventListener('mousedown', ev => ev.preventDefault());
  bt.addEventListener('click', () => { if (alvo) calc.abrir(alvo); });

  /* calculadora */
  const pn = document.createElement('div');
  pn.setAttribute('role', 'dialog'); pn.setAttribute('aria-label', 'Calculadora');
  pn.style.cssText = 'position:fixed;z-index:61;display:none;width:280px;max-width:calc(100vw - 16px);background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line,#ccc);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.25);padding:10px';
  const K = [['C', '(', ')', '÷'], ['7', '8', '9', '×'], ['4', '5', '6', '−'], ['1', '2', '3', '+'], ['0', ',', '⌫', '=']];
  pn.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:14px">Calculadora</b><button type="button" data-x style="border:0;background:none;font-size:20px;cursor:pointer;color:inherit" aria-label="Fechar">×</button></div>
    <div data-ex style="font:600 15px/1.3 ui-monospace,Consolas,monospace;min-height:20px;text-align:right;word-break:break-all;color:var(--muted,#666)"></div>
    <div data-rs style="font:700 26px/1.2 ui-monospace,Consolas,monospace;text-align:right;margin-bottom:8px">0,00</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${K.flat().map(k => `<button type="button" data-k="${k}" style="height:46px;border-radius:10px;border:1px solid var(--line,#ccc);background:${/[÷×−+=]/.test(k) ? 'var(--blue-soft,#e8f0fa)' : 'var(--paper,#f5f6f8)'};color:inherit;font:600 19px/1 system-ui;cursor:pointer">${k}</button>`).join('')}</div>
    <button type="button" data-ok style="margin-top:8px;width:100%;height:44px;border:0;border-radius:10px;background:var(--blue,#13509B);color:#fff;font:600 16px/1 system-ui;cursor:pointer">Usar este valor</button>`;
  const calc = {
    aberta: false, el: null, ex: '',
    abrir(el) {
      this.el = el; this.ex = el.value.trim(); this.novo = true; this.aberta = true; hospeda(el, pn);
      const r = el.getBoundingClientRect(), W = Math.min(280, window.innerWidth - 16);
      let top = r.bottom + 6; if (top + 420 > window.innerHeight) top = Math.max(8, r.top - 426);
      pn.style.left = Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8)) + 'px'; pn.style.top = top + 'px';
      pn.style.display = 'block'; escondeBotao(); this.mostra(); pn.querySelector('[data-ok]').focus();
    },
    fechar() { this.aberta = false; pn.style.display = 'none'; const el = this.el; this.el = null; if (el) el.focus(); },
    mostra() { const v = avaliar(this.ex); pn.querySelector('[data-ex]').textContent = this.ex || ' '; pn.querySelector('[data-rs]').textContent = v == null ? (this.ex ? '…' : '0,00') : fmt(v); },
    tecla(k) {
      if (this.novo && /^[0-9,(]$/.test(k)) this.ex = '';   // 1ª tecla número: começa conta nova; 1ª tecla + − × ÷: soma ao valor do campo
      this.novo = false;
      if (k === 'C') this.ex = '';
      else if (k === '⌫') this.ex = this.ex.slice(0, -1);
      else if (k === '=') { const v = avaliar(this.ex); if (v != null) this.ex = fmt(v); }
      else this.ex += ({ '×': '*', '÷': '/', '−': '-' })[k] || k;
      this.mostra();
    },
    usar() { const el = this.el; if (!el) return; if (this.ex.trim() && aplicar(el, this.ex)) { el.dataset.ant = el.value; } this.fechar(); }
  };
  pn.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-x')) calc.fechar(); else if (b.hasAttribute('data-ok')) calc.usar(); else if (b.dataset.k) calc.tecla(b.dataset.k);
  });
  document.addEventListener('keydown', ev => {
    if (!calc.aberta) return;
    const k = ev.key, mapa = { '*': '×', 'x': '×', 'X': '×', '/': '÷', '-': '−', '+': '+', '.': ',', ',': ',', '(': '(', ')': ')', 'Backspace': '⌫', 'Delete': 'C' };
    if (/^[0-9]$/.test(k)) calc.tecla(k);
    else if (mapa[k]) calc.tecla(mapa[k]);
    else if (k === 'Enter' || k === '=') { if (k === '=') calc.tecla('='); else calc.usar(); }
    else if (k === 'Escape') calc.fechar();
    else return;
    ev.preventDefault(); ev.stopPropagation();
  }, true);
  document.addEventListener('mousedown', ev => { if (calc.aberta && !pn.contains(ev.target) && ev.target !== bt) calc.fechar(); }, true);
  const liga = () => { document.body.appendChild(bt); document.body.appendChild(pn); };
  if (document.body) liga(); else document.addEventListener('DOMContentLoaded', liga);
})();
