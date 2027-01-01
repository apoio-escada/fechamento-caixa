/* Leitor da fita "Fechamento turno" do B2Click – PDV Fechamento 1.1.0
 * Lê a foto no próprio aparelho (Tesseract), sem mandar a imagem para nenhum serviço de fora.
 * LEITOR.ler(arquivo, avisar) -> dados parciais da foto; LEITOR.juntar([...]) -> fechamento inteiro, com a lista do que conferir. */
(function () {
  const V = '5.1.1', CDN = 'https://cdn.jsdelivr.net/npm/';
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const N = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9+\/ ]/g, ' ').replace(/\s+/g, ' ').trim();
  /* códigos e nomes do B2Click (relatório por forma de pagamento de 2026) */
  const FORMAS = [[1, 'DINHEIRO'], [2, 'NOTAS A COBRAR'], [4, 'CHEQUE A VISTA'], [5, 'CHEQUE PROXIMO'], [6, 'VALE DE TERCEIRO'], [8, 'REPOM 2.0'], [10, 'AMERICAN EXPRESS'], [12, 'ELO CREDITO'], [13, 'FLEX CAR'], [15, 'MASTERCARD CREDITO'], [16, 'VISA CREDITO'], [17, 'ELO DEBITO'], [20, 'REDESHOP'], [21, 'VISA ELECTRON'], [23, 'ADIANTAMENTO DE CLIENTE'], [24, 'DEPOSITO DE CLIENTE'], [25, 'VALE CARD'], [26, 'TICKET LOG'], [27, 'SODEXO FROTA PASS/PLUXEE'], [28, 'SODEXO WIZEO/PLUXEE'], [30, 'POLICARD'], [31, 'NUTRICASH'], [34, 'FITCARD'], [36, 'ALELO AUTO'], [39, 'AUTORIZACAO MANUAL GOOD CARD'], [41, 'AUTORIZACAO MANUAL NUTRICASH'], [44, 'PAGBEM'], [47, 'CTF'], [48, 'CTF BR'], [49, 'AUTORIZACAO MANUAL ALELO AUTO'], [56, 'PROFROTAS'], [57, 'ABASTECIMENTO GERADOR'], [61, 'AUTORIZACAO MANUAL VALE CARD'], [63, 'VISA PARCELADO 3X'], [64, 'MASTERCARD PARCELADO 3X'], [65, 'ELO PARCELADO 3X'], [70, 'RODO BANK'], [71, 'SENFF NET'], [74, 'REDE FROTA'], [80, 'E-FRETE'], [81, 'PICPAY'], [85, 'TIP CARD - GREEN NET'], [88, 'TRUCKPAG'], [89, 'AUTORIZACAO MANUAL TRUCKPAG'], [93, 'EFLEET'], [95, 'CARTAO GASOLA'], [102, 'TMPAY'], [103, 'VR AUTO'], [105, 'FITCARD - MANUAL'], [109, 'AUTORIZACAO MANUAL TICKET LOG'], [116, 'X7 - BANK'], [118, 'PIX ITAU B2PAY'], [124, 'PICHILAU+'], [127, 'PIX ITAU B2PAY - PDV'], [130, 'MASTERCARD PARCELADO 10X'], [132, 'VISA PARCELADO 10X']];
  function dist(a, b) { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
  const parece = (a, b) => 1 - dist(a, b) / Math.max(a.length, b.length, 1);
  /* o papel corta o nome em 19 letras ("ADIANTAMENTO DE CLI") */
  const tipoC = t => /CREDI?T/.test(t) ? 'C' : /DEBI?T/.test(t) ? 'D' : '';
  /* o papel corta o nome em 19 letras: várias "AUTORIZACAO MANUAL ..." ficam iguais; aí quem decide é o código (ou a ordem) */
  function achaForma(nome, cod, ant) {
    nome = N(nome); if (nome.length < 3) return null; const c = [];
    for (const f of FORMAS) { const alvo = N(f[1]); if (tipoC(nome) !== tipoC(alvo) && tipoC(nome)) continue; c.push({ f, s: Math.max(parece(nome, alvo), parece(nome, alvo.slice(0, 19).trim())) + (f[0] && f[0] === cod ? 0.15 : 0) - (f[0] && ant && f[0] <= ant && nome.length > 4 ? 0.12 : 0) }); }
    c.sort((a, b) => b.s - a.s); let m = c[0]; if (!m || m.s < (nome.length <= 4 ? 0.67 : 0.68)) return null;
    const ig = c.filter(x => m.s - x.s < 0.001); if (ig.length > 1) { const d = ig.filter(x => x.f[0] > (ant || 0)).sort((a, b) => dist(String(a.f[0]), String(cod || '')) - dist(String(b.f[0]), String(cod || '')) || a.f[0] - b.f[0]); m = d[0] || m; return { cod: m.f[0], nome: m.f[1], s: Math.min(m.s, 0.94), incerta: true }; }
    return { cod: m.f[0] || cod || null, nome: m.f[1], s: m.s };
  }

  /* ---------- Tesseract ---------- */
  let wp = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('script')); document.head.appendChild(s); });
  function worker(avisar) {
    if (wp) return wp;
    wp = (async () => {
      if (!window.Tesseract) await script(`${CDN}tesseract.js@${V}/dist/tesseract.min.js`);
      if (!window.OCR_POR_B64) await script(new URL('../ocr/por-traineddata.js', location.href).href);
      const src = `const B="${window.OCR_POR_B64}";const of=self.fetch.bind(self);self.fetch=(u,o)=>{if(String(u).indexOf('por.traineddata')>=0){const s=atob(B),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return Promise.resolve(new Response(a))}return of(u,o)};importScripts("${CDN}tesseract.js@${V}/dist/worker.min.js");`;
      const base = { workerPath: URL.createObjectURL(new Blob([src], { type: 'application/javascript' })), workerBlobURL: false, corePath: `${CDN}tesseract.js-core@${V}`, langPath: 'https://app.local/ocr', logger: m => { if (avisar && /load|init/i.test(m.status || '')) avisar('Preparando o leitor (só na 1ª vez)… ' + Math.round((m.progress || 0) * 100) + '%'); } };
      try { return await Tesseract.createWorker('por', 1, base); } catch (e) { return await Tesseract.createWorker('por', 1, { ...base, cacheMethod: 'none' }); }
    })();
    wp.catch(() => { wp = null; }); return wp;
  }

  /* ---------- imagem ---------- */
  async function abrir(f) { if (f instanceof HTMLCanvasElement) return f; try { return await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { return await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(f); }); } }
  function tela(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function girar(c, g) { if (!g) return c; const t = g % 180 !== 0; const o = tela(t ? c.height : c.width, t ? c.width : c.height); const x = o.getContext('2d', { willReadFrequently: true }); x.translate(o.width / 2, o.height / 2); x.rotate(g * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2); return o; }
  /* cinza + tira a sombra (divide pelo fundo borrado): deixa o papel branco e a letra escura, mesmo em foto mal iluminada */
  function limpar(bmp, lado) {
    const k = Math.min(lado / Math.max(bmp.width, bmp.height), 1.6), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
    const c = tela(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, W, H);
    const im = x.getImageData(0, 0, W, H), d = im.data, g = new Uint8Array(W * H); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    const q = 8, w = Math.ceil(W / q), h = Math.ceil(H / q), m = new Float32Array(w * h);   // fundo = maior tom de cada quadrinho, borrado
    for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const i = (y / q | 0) * w + (X / q | 0), v = g[y * W + X]; if (v > m[i]) m[i] = v; }
    const max3 = a => { const o = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { let v = 0; for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const Y = y + b, Z = X + e; if (Y >= 0 && Y < h && Z >= 0 && Z < w && a[Y * w + Z] > v) v = a[Y * w + Z]; } o[y * w + X] = v; } return o; };
    const med = a => { const o = new Float32Array(a.length), R = 2; for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { let s = 0, n = 0; for (let b = -R; b <= R; b++) for (let e = -R; e <= R; e++) { const Y = y + b, Z = X + e; if (Y >= 0 && Y < h && Z >= 0 && Z < w) { s += a[Y * w + Z]; n++; } } o[y * w + X] = s / n; } return o; };
    const bg = med(max3(m));
    /* papel = maior mancha clara; o resto (mesa, mão) vira branco e a foto é cortada no papel */
    const ord = Array.from(bg).sort((p, q0) => p - q0), lim = Math.max(80, ord[Math.floor(ord.length * 0.95)] * 0.62), mk = new Int32Array(w * h); let maior = null, id = 0;
    for (let s0 = 0; s0 < mk.length; s0++) { if (mk[s0] || bg[s0] < lim) continue; id++; const P = [s0]; mk[s0] = id; let n = 0, X0 = w, X1 = 0, Y0 = h, Y1 = 0;
      while (P.length) { const i = P.pop(), X = i % w, Y = i / w | 0; n++; if (X < X0) X0 = X; if (X > X1) X1 = X; if (Y < Y0) Y0 = Y; if (Y > Y1) Y1 = Y;
        for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = X + e, b = Y + f; if (a >= 0 && a < w && b >= 0 && b < h) { const j = b * w + a; if (!mk[j] && bg[j] >= lim) { mk[j] = id; P.push(j); } } } }
      if (!maior || n > maior.n) maior = { id, n, X0, X1, Y0, Y1 }; }
    const dentro = new Uint8Array(w * h); if (maior) for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) { let ok = 1; for (let b = -2; b <= 2 && ok; b++) for (let e = -2; e <= 2; e++) { const yy = Y + b, xx = X + e; if (yy >= 0 && yy < h && xx >= 0 && xx < w && mk[yy * w + xx] !== maior.id) { ok = 0; break; } } dentro[Y * w + X] = ok; }
    for (let y = 0; y < H; y++) { const fy = Math.min(h - 1.001, Math.max(0, y / q - 0.5)), y0 = fy | 0, ty = fy - y0; for (let X = 0; X < W; X++) {
      const fx = Math.min(w - 1.001, Math.max(0, X / q - 0.5)), x0 = fx | 0, tx = fx - x0, i = y0 * w + x0;
      let v = 255; if (dentro[(y / q | 0) * w + (X / q | 0)]) { const b = (bg[i] * (1 - tx) + bg[i + 1] * tx) * (1 - ty) + (bg[i + w] * (1 - tx) + bg[i + w + 1] * tx) * ty; v = 255 * g[y * W + X] / b; v = (v - 95) * 255 / 145; v = v < 0 ? 0 : v > 255 ? 255 : v; }
      const j = (y * W + X) * 4; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; } }
    x.putImageData(im, 0, 0); if (!maior) return c;
    const cx = maior.X0 * q, cy = maior.Y0 * q, cW = Math.min(W, (maior.X1 + 1) * q) - cx, cH = Math.min(H, (maior.Y1 + 1) * q) - cy; const o = tela(cW + 40, cH + 40), z = o.getContext('2d', { willReadFrequently: true }); z.fillStyle = '#fff'; z.fillRect(0, 0, o.width, o.height); z.drawImage(c, cx, cy, cW, cH, 20, 20, cW, cH); return o;
  }
  /* as linhas de texto estão deitadas ou em pé? (contraste entre faixas vizinhas) */
  function deitada(c) {
    const k = 700 / Math.max(c.width, c.height), W = Math.round(c.width * k), H = Math.round(c.height * k), t = tela(W, H), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, B = 170; let lin = 0, col = 0, nl = 0, nc = 0;
    for (let bx = 0; bx + B <= W; bx += B / 2) { let a = null; for (let y = 0; y < H; y++) { let s = 0; for (let X = bx; X < bx + B; X++) s += 255 - d[(y * W + X) * 4]; if (a !== null) { lin += (s - a) ** 2; nl++; } a = s; } }
    for (let by = 0; by + B <= H; by += B / 2) { let a = null; for (let X = 0; X < W; X++) { let s = 0; for (let y = by; y < by + B; y++) s += 255 - d[(y * W + X) * 4]; if (a !== null) { col += (s - a) ** 2; nc++; } a = s; } }
    return col / Math.max(1, nc) > lin / Math.max(1, nl);
  }
  const PISTAS = /DINHEIRO|TOTAL|CREDITO|SANGRIA|FECHAMENTO|TURNO|CAIXA|RECEBIMENTO|PAGAMENTO|RESUMO|SUPRIMENTO|FROTA|TICKET|VALOR|OPERADOR|VENDA/g;
  const nota = t => new Set(N(t).match(PISTAS) || []).size;

  /* ---------- números ---------- */
  function valor(t) {   // aceita 14 035,64 · 523/17 · 2:655,72; devolve null se não dá para ter certeza dos centavos
    t = String(t || '').replace(/[OoQ]/g, '0').replace(/[lI|]/g, '1').replace(/[^\d.,:;\/ ]/g, '').trim();
    const m = /(\d[\d.,:;\/ ]*)[.,:;\/ ]\s?(\d{2})$/.exec(t); if (!m) return null; const i = m[1].replace(/\D/g, ''); return i.length > 7 ? null : r2(+i + (+m[2]) / 100);
  }
  const moeda = /\d{1,3}(?:[.:,]\s?\d{3})*,\s?\d{2}(?!\d)/;
  const alt = b => b.y1 - b.y0;

  async function ler(f, avisar) {
    const dizer = avisar || (() => { }); const w = await worker(dizer); dizer('Limpando a foto…');
    const bmp = await abrir(f); let c = limpar(bmp, 2300);
    let ops = deitada(c) ? [270, 90, 0, 180] : [0, 180, 270, 90]; let D = null, melhor = null;
    for (const g of ops) {
      dizer('Lendo a fita…'); const cg = girar(c, g); await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '', preserve_interword_spaces: '0' });
      const r = await w.recognize(cg); const s = nota(r.data.text); if (!melhor || s > melhor.s) melhor = { s, D: r.data, c: cg }; if (s >= 3) break;
    }
    return interpretar(melhor.D.lines || [], melhor.c, w, dizer, melhor.s, false);
  }
  /* linhas com posição → dados. exato = texto do próprio PDF (não precisa reler) */
  async function interpretar(linhas0, c, w, dizer, pistas, exato) {
    const L = (linhas0 || []).map(l => ({ t: l.text.replace(/\s+/g, ' ').trim(), n: N(l.text), b: l.bbox, w: l.words || [] })).filter(l => l.t);
    const o = { pistas, texto: L.map(l => l.t).join('\n'), cab: {}, val: {}, sangrias: [], opnf: [], formas: [], duvida: [] };
    if (pistas < 2) return o;
    /* relê só o pedaço do número, aceitando apenas algarismos */
    const reler = async (l, x0, x1, jeito, cru) => {
      if (exato) return cru ? '' : null;
      const h = Math.max(14, Math.min(alt(l.b), 60)), P = 12, k = (jeito === 2 ? 62 : jeito === 1 ? 34 : 46) / h, y0 = (l.yc != null ? l.yc : (l.b.y0 + l.b.y1) / 2) - h * 0.85, H = h * 1.7, W = x1 - x0; if (W < 12) return null;
      const t = tela(Math.round(W * k) + 2 * P, Math.round(H * k) + 2 * P), x = t.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.imageSmoothingQuality = 'high'; if (jeito === 2) x.filter = 'blur(1.1px)'; x.drawImage(c, x0, y0, W, H, P, P, W * k, H * k);
      const r = await w.recognize(t); return cru ? r.data.text : { v: valor(r.data.text), conf: r.data.confidence };
    };
    /* pedacinho da foto com a linha inteira, para a pessoa comparar com o número lido */
    const tira = (yc, h, x0, x1) => { if (!c) return ''; try { const H = h * 2, W = x1 - x0, k = Math.min(1, 520 / W), t = tela(Math.round(W * k), Math.round(H * k)), x = t.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(c, x0, yc - H / 2, W, H, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.6); } catch (e) { return ''; } };
    const soNum = async extra => exato ? null : w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.,' + (extra || '') });
    /* largura da letra e borda direita da coluna de valores (fonte de largura fixa) */
    const PV = []; for (const l of L) for (const p of l.w) if (moeda.test(p.text) && p.text.length >= 4) PV.push(p);
    const mediana = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    const cw = mediana(PV.map(p => (p.bbox.x1 - p.bbox.x0) / p.text.length)) || 14;
    /* votação: 1ª leitura (página inteira) x releituras só do número; precisa de 2 iguais */
    const decide = async (a, l, x0, x1) => {
      if (exato) return { v: a, ok: a != null };
      const votos = []; if (a != null) votos.push(a); const B = [];
      for (const j of [0, 1, 2]) { const b = await reler(l, x0, x1, j); if (b && b.v != null) { B.push(b); votos.push(b.v); } if (a != null && b && b.v != null && Math.abs(a - b.v) < 0.005) return { v: a, ok: j < 2 }; }
      const g = votos.find(v => votos.filter(q => Math.abs(q - v) < 0.005).length >= 3); if (g != null) return { v: g, ok: a == null };
      return { v: a != null ? a : (B.sort((p, q) => q.conf - p.conf)[0] || { v: null }).v, ok: false, alt: B[0] ? B[0].v : null };
    };
    /* cabeçalho */
    const full = L.map(l => l.t).join('\n'); let m;
    const linha = re => L.find(l => re.test(l.n));
    const lt = L.find(x => /MERO T\w*RNO|N\wMERO T/.test(x.n));
    if (lt) { await soNum(); const u = lt.w.filter(z => /\d/.test(z.text)); const cds = []; const add = t => { const q = /^0{3,}([1-9]\d{2,5})$/.exec(String(t).replace(/\D/g, '')); if (q) cds.push(+q[1]); }; add(lt.t.replace(/^.*?RNO/i, ''));
      if (u.length) for (const j of [0, 1, 2]) add(await reler({ b: u[0].bbox }, u[0].bbox.x0 - cw * 0.6, Math.max(u[0].bbox.x0 + cw * 9.8, u[0].bbox.x1 + cw * 0.7), j, true)); const g = (exato ? cds[0] : cds.find(v => cds.filter(q => q === v).length >= 2)) || null; o.cab.cod = g; }
    const dt = t => { const q = /(\d{2})\/(\d{2})\/(20\d{2})/.exec(t || ''); return q && +q[2] >= 1 && +q[2] <= 12 && +q[1] <= 31 ? `${q[3]}-${q[2]}-${q[1]}` : null; }, hr = t => { const q = /(\d{2}):\s?(\d{2}):\s?(\d{2})/.exec(t || ''); return q ? `${q[1]}:${q[2]}:${q[3]}` : ''; };
    let l = linha(/^\W*(ABERTURA|A\w{1,2} ?R?TURA|\w{0,2} ?\w{2,4}TURA)\b/); if (l) { o.cab.data = dt(l.t); o.cab.abertura = hr(l.t); if (!o.cab.abertura) { await soNum(':/'); const u = l.w.filter(z => /\d/.test(z.text)); if (u.length) for (const j of [0, 1, 2]) { const h0 = hr((await reler({ b: u[0].bbox }, u[0].bbox.x0 + cw * 13.4, u[0].bbox.x0 + cw * 22.6, j, true)).replace(/\s/g, '')); if (h0) { o.cab.abertura = h0; break; } } } }
    l = linha(/^\W*F\wCHAMENTO\b.*\d/); if (l) { if (!o.cab.data) o.cab.data = dt(l.t); o.cab.fechamento = hr(l.t); }
    l = linha(/^\W*[CG]A[IT1][XK]A\b\D*\d/) || linha(/^CA\w{2,3}A? 0?\d$/); if (l && (m = /(\d{1,2})\s*$/.exec(l.n))) o.cab.caixa = +m[1];
    l = L.find(x => /^TURNO\b\W*\d{1,2}$/.test(x.n)); if (l && (m = /(\d{1,2})$/.exec(l.n))) o.cab.turno = +m[1];
    const cf = L.findIndex(x => /CONFERENTE/.test(x.n)); if (cf > 0) for (let i = cf - 1; i >= Math.max(0, cf - 3); i--) if (/^[A-Z ]{8,}$/.test(L[i].n) && L[i].n.split(' ').length >= 2) { o.cab.nome = L[i].n; break; }
    const idx = re => L.findIndex(x => re.test(x.n));
    const iSg = idx(/LISTAGEM DE SAN|GEM DE SAN.RIAS/), iVf = idx(/VENDAS POR FUNC|POR FUNCIONARIO/), iOp0 = idx(/RES\w*( \w{1,3})? DE OP/), iFb = idx(/FICHA D?E? ?\w*ANHO/), iOp = iOp0 >= 0 ? iOp0 : iFb > 0 ? iFb - 1 : -1, iFm = idx(/POR FORMAS DE|FORMAS DE [PF]AGAM/), iTr = idx(/RESUMO DE TR/), iMv = idx(/RESUMO DO MOV|MOVIMENTO EM D/);
    await soNum();
    /* OPNF (fichas de banho) */
    const ate = (a, ...z) => { const q = z.filter(x => x > a); return q.length ? Math.min(...q) : L.length; };
    if (iOp >= 0) { let at = null; for (let i = iOp + 1; i < ate(iOp, iSg, iVf, iFm); i++) { const t = L[i];
        if (/FICHA|BANHO|REFEI|VALE/.test(t.n)) { const c0 = /^\W*(\d{1,3})\b/.exec(t.n); at = { cod: c0 ? +c0[1] : null, nome: t.t.replace(/^\W*\d{1,3}\s*[-–.]?\s*/, '').replace(/EANHO/i, 'BANHO').replace(/\(R\S{0,2}\s*/i, '(R$ ').trim(), qtd: null, valor: null }; const pg = /PAGA/.test(t.n), pp = /PICHI|LAU/.test(t.n), pr = /(\d{1,2},\d{2})/.exec(t.t); if (/BANHO|ANHO/.test(t.n) && (pg || pp)) { at.nome = pp ? 'FICHA DE BANHO - PICHILAU+' : 'FICHA DE BANHO - PAGA' + (pr ? ' (R$ ' + pr[1] + ')' : ''); at.cod = pp ? 15 : at.cod; } o.opnf.push(at); }
        else if (at && /^TOTA/.test(t.n) && !/GERAL/.test(t.n)) { const q = t.t.replace(/^\D+/, '').split(/\s+/); const a = valor(q[0]), b = valor(q[q.length - 1]); at.qtd = a == null ? null : Math.round(a); at.valor = b; const pr = /(\d+,\d{2})/.exec(at.nome); if (pr && at.qtd) { at.valor = r2(at.qtd * valor(pr[1])); } else if (/PICHILAU/i.test(at.nome) && at.qtd) at.valor = r2(at.qtd * 0.01); } } }
    /* sangrias */
    if (iSg >= 0) for (let i = iSg + 1; i < ate(iSg, iVf, iFm); i++) { const t = L[i]; if (/^\W*TOTA/.test(t.n)) { o.sgTotal = valor((moeda.exec(t.t) || [t.t.replace(/^\D+/, '')])[0]); break; } if (/OPERADOR|HO\wA VALOR/.test(t.n)) continue;
        const p = [...t.w].reverse().find(q => /\d/.test(q.text) && q.text.length >= 4); if (!p) continue; const mm = moeda.exec(t.t.replace(/\d{2}\s?:\s?\d{2}/, ' ')); const a = mm ? valor(mm[0]) : null; if (a == null && !/\d{2}\s?:\s?\d{2}/.test(t.t)) continue;
        const v = await decide(a, { b: p.bbox }, Math.max(0, p.bbox.x1 - cw * 9.4), p.bbox.x1 + cw * 0.7); const hm = /(\d{2})\s?:\s?(\d{2})/.exec(t.t); o.sangrias.push({ hora: hm ? hm[1] + ':' + hm[2] : '', valor: v.v, ok: v.ok }); }
    /* vendas por funcionário */
    if (iVf >= 0) for (let i = iVf + 1; i < ate(iVf, iFm); i++) if (/TOTAL GERAL/.test(L[i].n)) { const q = moeda.exec(L[i].t); if (q) o.val.vendas = valor(q[0]); break; }
    /* formas de pagamento */
    const y1 = iFm >= 0 ? iFm : -1, y2 = iTr > y1 ? iTr : iMv > y1 ? iMv : L.length; const linF = [];
    for (let i = y1 + 1; i < y2; i++) { const t = L[i]; if (/^TOTAL\b|COD NOME|LISTAGEM|SANGRIA|TURNO|MOVIMENTO|VENDA |BANHO|\d{2}\/\d{2}/.test(t.n)) continue;
      const cm = /^\W*(\d{1,3})\W+(.*)$/.exec(t.t); const cod = cm ? +cm[1] : null; const resto = (cm ? cm[2] : t.t);
      const nm = N(resto).replace(/ B2PAY.*$/, m0 => m0.slice(0, 11)).replace(/\s+\S{1,3}(\s+[\d ]+)$/, '$1').replace(/(\s+[\dOQ]{1,}){1,5}$/, ''); let fm = null;
      for (const cand of [nm, nm.replace(/\s\S{1,3}$/, ''), N(t.t).replace(/^\S{1,4}\s/, '').replace(/[\d ]+$/, ''), nm.replace(/^\S{1,2}\s/, '')]) { const ult = linF[linF.length - 1]; const x = achaForma(cand, cod, ult ? (ult.fm && ult.fm.cod) || ult.cod || 0 : 0); if (x && (!fm || x.s > fm.s)) fm = x; }
      if (!fm && !(iFm >= 0 && cod && nm.length >= 4 && moeda.test(t.t))) continue; if (iFm < 0 && !(fm && fm.s > 0.8 && moeda.test(t.t))) continue;
      if (fm && fm.nome === 'DINHEIRO' && /%|INFOR|LIQ|VENDA/.test(t.t.toUpperCase())) continue; linF.push({ t, cod, nm, fm }); }
    /* forma nova: o código impresso não é o da forma parecida e está na ordem da fita (os códigos vêm em ordem crescente) */
    const cru = q => q.nm.replace(/^\W+|\W+$/g, ''); const usados = new Set();
    linF.forEach((q, i) => { const k = q.fm && q.fm.cod; const ant = i ? (linF[i - 1].fm && linF[i - 1].fm.cod) || linF[i - 1].cod || 0 : 0; const prox = linF.slice(i + 1).map(z => z.fm && z.fm.cod).find(Boolean) || 9999;
      const emOrdem = q.cod && q.cod > ant && q.cod < prox; const conhecida = FORMAS.some(z => z[0] && z[0] === q.cod);
      if (q.fm && ((k && q.cod !== k && emOrdem && !conhecida && q.fm.s < 0.95) || (k && usados.has(k)))) q.fm = null;
      if (!q.fm) { q.nova = true; if (!emOrdem) q.cod = null; } else if (k) usados.add(k); });
    if (linF.length) {
      /* borda direita da coluna (acompanha papel torto: reta x = a*y + b pelos valores lidos) */
      const pts = linF.map(q => { const p = q.t.w.filter(z => /\d{2}\W*$/.test(z.text) && moeda.test(z.text)).pop(); return p ? { y: (p.bbox.y0 + p.bbox.y1) / 2, x: p.bbox.x1 } : null; }).filter(Boolean);
      let R = null; if (pts.length >= 3) { let best = null; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const dy = pts[j].y - pts[i].y; if (Math.abs(dy) < 40) continue; const a = (pts[j].x - pts[i].x) / dy, b = pts[i].x - a * pts[i].y; if (Math.abs(a) > 0.25) continue; const n = pts.filter(q => Math.abs(q.x - (a * q.y + b)) < cw * 0.7).length; if (!best || n > best.n) best = { a, b, n }; } if (best) R = y => best.a * y + best.b; }
      for (const [k, q] of linF.entries()) { dizer(`Conferindo os valores… ${k + 1} de ${linF.length}`);
        const ws = q.t.w; const up = ws.filter(z => moeda.test(z.text)).pop(); const yc = up ? (up.bbox.y0 + up.bbox.y1) / 2 : (q.t.b.y0 + q.t.b.y1) / 2; const xr = R ? R(yc) : up ? up.bbox.x1 : q.t.b.x1;
        const ref = ws[0] ? { b: up ? up.bbox : ws[0].bbox, yc } : q.t; if (alt(ref.b) > cw * 2.4 || alt(ref.b) < cw * 0.9) ref.b = { y0: yc - cw * 0.8, y1: yc + cw * 0.8 };
        const dir = ws.filter(z => (z.bbox.x0 + z.bbox.x1) / 2 > xr - cw * 9.7 && (z.bbox.x0 + z.bbox.x1) / 2 < xr + cw && /\d/.test(z.text)).map(z => z.text).join(' ');
        const a = valor((moeda.exec(dir) || [dir])[0]); const v = await decide(a, ref, xr - cw * 9.6, xr + cw * 0.7);
        const qw = ws.filter(z => { const xm = (z.bbox.x0 + z.bbox.x1) / 2; return xm > xr - cw * 14 && xm < xr - cw * 9.7 && /^\d{1,3}$/.test(z.text); }).pop();
        if (!v.v) continue; let qtd = qw ? +qw.text : null; const q2 = parseInt(String(await reler(ref, xr - cw * 13.2, xr - cw * (v.v >= 10000 ? 9.6 : 10), 0, true) || '').replace(/\D/g, ''), 10); if (!exato && qtd !== q2) qtd = null;
        o.formas.push({ cod: q.fm ? q.fm.cod || q.cod : q.cod, nome: q.fm ? q.fm.nome : cru(q), nova: !!q.nova, qtd, total: v.v, ok: v.ok, img: tira(yc, cw * 1.9, Math.max(0, xr - cw * 40), xr + cw * 1.2), s: q.fm ? q.fm.s : 0 }); }
    }
    /* movimento em dinheiro */
    const CAMPOS = [['suprimento', /^\W*\w{0,2}UPRIMENT/], ['dinheiro', /D?INHEIRO DE V/], ['trocos', /T?ROCOS EM/], ['sangrias', /SAN\w{1,2}RIAS EM/], ['retiradas', /RET\wRADAS/], ['liquido', /LI\wUIDO/], ['informado', /DINHEIRO \w{0,3}FO\w?MADO|DINHEIRO\s+\w*ORMADO|NHEIRO INF/], ['sf', /(SO\w{1,2}A|FA\wTA) D\w CA/]];
    if (iMv >= 0 || L.some(x => CAMPOS[7][1].test(x.n))) { const achados = [];
      for (const [k, re] of CAMPOS) { const t = L.find((x, i) => i > Math.max(iMv, -1) && re.test(x.n)); if (t) achados.push([k, t]); }
      const xs = achados.map(([, t]) => t.w.filter(z => moeda.test(z.text)).pop()).filter(Boolean).map(p => p.bbox.x1); const xr0 = mediana(xs);
      for (const [k, t] of achados) { const p = t.w.filter(z => moeda.test(z.text)).pop(); const xr = p ? p.bbox.x1 : xr0 || t.b.x1; const cau = moeda.exec(t.t); const a = cau ? valor(cau[0]) : null;
        const u = p || [...t.w].reverse().find(z => /\d/.test(z.text)) || t.w[t.w.length - 1]; const v = await decide(a, { b: u.bbox }, xr - cw * 9.6, xr + cw * 0.8); if (v.v == null) continue;
        o.val[k] = k === 'sf' && /FA\wTA/.test(t.n) ? -v.v : v.v; if (!v.ok) o.duvida.push(k); } }
    return o;
  }

  /* ---------- PDF do B2Click (texto do arquivo; se for só imagem, lê como foto) ---------- */
  let pj = null; const pdfjs = () => window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : pj || (pj = script('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js').then(() => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; return pdfjsLib; }).catch(e => { pj = null; throw e; }));
  /* o PDF do B2Click não traz as fontes: "Arial,Bold" virava outras letras na tela ("ESCADA BR" ilegível). Troca só o nome da fonte, do mesmo tamanho, na cópia usada para ver */
  const prepara = () => { pdfjs().catch(() => { pj = null; }); };   // deixa o leitor de PDF pronto antes de precisar
  async function abrirPdf(f) { const lib = await pdfjs(), d = new Uint8Array(await f.arrayBuffer()), a = [...'/Arial,Bold'].map(c => c.charCodeAt(0)), n = [...'/ArialBold '].map(c => c.charCodeAt(0)); for (let i = d.indexOf(47); i >= 0 && i < d.length - 10; i = d.indexOf(47, i + 1)) if (a.every((c, k) => d[i + k] === c)) d.set(n, i); return lib.getDocument({ data: d }).promise; }
  async function paginaCanvas(pg, larg, giro) { const v0 = pg.getViewport({ scale: 1, rotation: ((pg.rotate + (giro || 0)) % 360 + 360) % 360 }); let k = larg / v0.width; k = Math.min(k, 14000 / v0.height); const v = pg.getViewport({ scale: k, rotation: v0.rotation }), c = tela(Math.ceil(v.width), Math.ceil(v.height)), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: v }).promise; return { c, v }; }
  function linhasPdf(tc, v) { // pedaços de texto → palavras com posição → linhas
    const W = []; for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const t = pdfjsLib.Util.transform(v.transform, it.transform), h = Math.hypot(t[2], t[3]) || 10, larg = it.width * v.scale, cw = larg / Math.max(1, it.str.length); let re = /\S+/g, m; while (m = re.exec(it.str)) W.push({ text: m[0], bbox: { x0: t[4] + m.index * cw, x1: t[4] + (m.index + m[0].length) * cw, y0: t[5] - h * 0.75, y1: t[5] + h * 0.15 }, y: t[5], h }); }
    W.sort((a, b) => a.y - b.y || a.bbox.x0 - b.bbox.x0); const L = []; for (const p of W) { const l = L[L.length - 1]; if (l && Math.abs(p.y - l.y) < Math.max(2, p.h * 0.45)) l.words.push(p); else L.push({ y: p.y, words: [p] }); }
    return L.map(l => { const w = l.words.sort((a, b) => a.bbox.x0 - b.bbox.x0), J = []; for (const p of w) { const u = J[J.length - 1], cw = (p.bbox.x1 - p.bbox.x0) / p.text.length; if (u && p.bbox.x0 - u.bbox.x1 < cw * 0.35) { u.text += p.text; u.bbox.x1 = p.bbox.x1; } else J.push({ text: p.text, bbox: { ...p.bbox } }); } return { text: J.map(p => p.text).join(' '), words: J, bbox: { x0: J[0].bbox.x0, x1: J[J.length - 1].bbox.x1, y0: Math.min(...J.map(p => p.bbox.y0)), y1: Math.max(...J.map(p => p.bbox.y1)) } }; }); }
  async function lerPdf(f, avisar) {
    const dizer = avisar || (() => { }); dizer('Abrindo o PDF…'); const doc = await abrirPdf(f), out = [];
    for (let n = 1; n <= Math.min(doc.numPages, 12); n++) { const pg = await doc.getPage(n), tc = await pg.getTextContent(), chars = tc.items.reduce((s, i) => s + i.str.trim().length, 0);
      if (chars > 60) { let bom = null; for (const giro of [0, 90, 270, 180]) { const v = pg.getViewport({ scale: 2, rotation: (pg.rotate + giro) % 360 }); const em = tc.items.filter(i => { const t = pdfjsLib.Util.transform(v.transform, i.transform); return i.str.trim() && t[0] > Math.abs(t[1]) * 3; }).length; if (!bom || em > bom.em) bom = { em, giro }; if (em > tc.items.length * 0.4) break; }
        const { c, v } = await paginaCanvas(pg, 1000, bom.giro); const li = linhasPdf(tc, v); const p = await interpretar(li, c, null, dizer, nota(li.map(l => l.text).join('\n')), true); p.pdf = true; out.push(p); if (p.pistas >= 2) continue; out.pop(); }
      const { c } = await paginaCanvas(pg, 1100, 0); for (let y = 0; y < c.height; y += 2100) { const h = Math.min(2300, c.height - y), t = tela(c.width, h); t.getContext('2d').drawImage(c, 0, -y); if (h < 60) break; out.push(await ler(t, m => dizer(m))); if (y + h >= c.height) break; } }
    return out.length ? out : [{ pistas: 0, cab: {}, val: {}, sangrias: [], opnf: [], formas: [], duvida: [] }];
  }
  async function verPdf(f) { const doc = await abrirPdf(f), o = []; for (let n = 1; n <= Math.min(doc.numPages, 8); n++) o.push((await paginaCanvas(await doc.getPage(n), 1000, 0)).c.toDataURL('image/jpeg', 0.8)); return o; }
  /* imagem única (conteúdo recortado) para a impressora térmica de 80 mm */
  /* econômico: tira a lista de vale-brindes (fica o total) e encolhe os espaços em branco; o lugar da assinatura continua */
  async function encurta(pg, q) {
    const L = linhasPdf(await pg.getTextContent(), q.v).map(l => ({ n: N(l.text), t: l.text, b: l.bbox })), x = q.c.getContext('2d', { willReadFrequently: true }), W = q.c.width; if (L.length < 5) return q.c;
    const i = L.findIndex(l => /LISTAGEM DE VALE/.test(l.n)), j = i < 0 ? -1 : L.findIndex((l, k) => k > i && /^TOTAL/.test(l.n)); if (i >= 0 && j > i + 1) { x.fillStyle = '#fff'; x.fillRect(0, L[i].b.y1 + 2, W, L[j].b.y0 - L[i].b.y1 - 4); }
    const alt0 = L.map(l => l.b.y1 - l.b.y0).sort((a, b) => a - b)[L.length >> 1], d = x.getImageData(0, 0, W, q.c.height).data, max = Math.round(alt0 * 0.45), F = []; let vazio = 0, ini = -1;
    for (let y = 0; y < q.c.height; y++) { let tem = false; for (let X = 0; X < W; X += 2) { const k = (y * W + X) * 4; if (d[k] + d[k + 1] + d[k + 2] < 600) { tem = true; break; } } if (tem) { if (ini < 0) { ini = y; const as = L.some(l => /^\s*_{6,}/.test(l.t) && y >= l.b.y0 - 4 && y <= l.b.y1 + 8); F.push({ gap: Math.min(vazio, as ? alt0 * 3.2 : max), y0: y }); } vazio = 0; } else { if (ini >= 0) { F[F.length - 1].y1 = y; ini = -1; } vazio++; } } if (ini >= 0) F[F.length - 1].y1 = q.c.height; if (!F.length) return q.c;
    const o = tela(W, Math.ceil(F.reduce((t, a) => t + a.gap + a.y1 - a.y0, 0)) + 4), z = o.getContext('2d', { willReadFrequently: true }); z.fillStyle = '#fff'; z.fillRect(0, 0, W, o.height); let Y = 0; for (const a of F) { Y += Math.round(a.gap); z.drawImage(q.c, 0, a.y0, W, a.y1 - a.y0, 0, Y, W, a.y1 - a.y0); Y += a.y1 - a.y0; } return o;
  }
  async function paraTermica(f, larg = 1100, curto) {
    const C = []; if (/pdf/i.test(f.type)) { const doc = await abrirPdf(f); for (let n = 1; n <= Math.min(doc.numPages, 12); n++) { const pg = await doc.getPage(n), q = await paginaCanvas(pg, 1800, 0); let c = q.c; if (curto) try { c = await encurta(pg, q); } catch (e) { c = (await paginaCanvas(pg, 1800, 0)).c; } C.push(c); } } else { const b = await abrir(f), k = Math.min(1, 1800 / b.width), t = tela(Math.round(b.width * k), Math.round(b.height * k)); t.getContext('2d').drawImage(b, 0, 0, t.width, t.height); C.push(t); }
    const R = C.map(c => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0; for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) { const i = (y * c.width + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 480) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } return x1 > x0 ? { c, x0: Math.max(0, x0 - 8), y0: Math.max(0, y0 - 8), w: Math.min(c.width, x1 + 10) - Math.max(0, x0 - 8), h: Math.min(c.height, y1 + 10) - Math.max(0, y0 - 8) } : null; }).filter(Boolean);
    if (!R.length) throw new Error('O arquivo está em branco.'); const mw = Math.max(...R.map(q => q.w)); let k = larg / mw; const H = R.reduce((s, q) => s + q.h, 0); if (H * k > 15000) k = 15000 / H; const o = tela(Math.round(mw * k), Math.round(H * k) + 20), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high'; let y = 0; for (const q of R) { x.drawImage(q.c, q.x0, q.y0, q.w, q.h, 0, y, q.w * k, q.h * k); y += q.h * k; } return o.toDataURL('image/png').split(',')[1];
  }

  /** As letras do PDF, com a posição, o tamanho e a fonte de cada uma, para a impressora escrever em texto (sem virar imagem). null = PDF com imagem ou texto virado */
  async function textoPdf(f) {
    try { const doc = await abrirPdf(f), itens = []; let w = 0, Y = 0; if (doc.numPages > 12) return null;
      for (let n = 1; n <= doc.numPages; n++) { const pg = await doc.getPage(n), v = pg.getViewport({ scale: 1 }), op = await pg.getOperatorList(), O = pdfjsLib.OPS; if (pg.rotate || op.fnArray.some(x => [O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject, O.paintJpegXObject].includes(x))) return null;
        const tc = await pg.getTextContent({ disableCombineTextItems: true }); w = Math.max(w, v.width);
        /* o B2Click deixa texto escondido (cortado) dentro do PDF: só vai o que aparece quando ele é aberto */
        const k = 3, vk = pg.getViewport({ scale: k }), cv = tela(Math.ceil(vk.width), Math.ceil(vk.height)), cx = cv.getContext('2d', { willReadFrequently: true }); await pg.render({ canvasContext: cx, viewport: vk }).promise;
        const aparece = (x, y, s, larg) => { const X = Math.max(0, Math.floor(x * k)), T = Math.max(0, Math.floor((y - s * 0.78) * k)), W = Math.min(cv.width - X, Math.ceil(larg * k)), H = Math.min(cv.height - T, Math.ceil(s * 1.0 * k)); if (W < 1 || H < 1) return false; const d = cx.getImageData(X, T, W, H).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 90 && d[i] + d[i + 1] + d[i + 2] < 480) return true; return false; };
        for (const i of tc.items) { if (!i.str || !i.str.trim()) continue; const t = pdfjsLib.Util.transform(v.transform, i.transform); if (Math.abs(t[1]) > 0.01 || t[0] <= 0) return null; { const s0 = Math.hypot(t[2], t[3]), a = i.width / 3; if (!aparece(t[4], t[5], s0, i.width) || (/^[\s_=.*-]+$/.test(i.str) && !(aparece(t[4], t[5], s0, a) && aparece(t[4] + 2 * a, t[5], s0, a)))) continue; } let nome = ''; try { nome = pg.commonObjs.get(i.fontName).name || ''; } catch (e) { } const mono = /courier|mono/i.test(nome), s = Math.hypot(t[2], t[3]), b = /bold/i.test(nome) ? 1 : 0, fo = mono ? 'Courier New' : /times/i.test(nome) ? 'Times New Roman' : 'Arial', y = Y + t[5];
          if (mono) for (const m of i.str.matchAll(/\S+/g)) itens.push([m[0], t[4] + m.index * i.width / i.str.length, y, s, fo, b, m[0].length * i.width / i.str.length]); else itens.push([i.str, t[4], y, s, fo, b, i.width]); }
        Y += v.height; }
      return itens.reduce((t, i) => t + i[0].length, 0) > 60 ? { v: 1, w, h: Y, itens, linhas: [] } : null; } catch (e) { console.error(e); return null; }
  }
  /* impressora de folha: a mesma fita, em colunas numa página A4 (corta só em linha em branco) */
  async function colunas(f) {
    const im = new Image(); im.src = 'data:image/png;base64,' + await paraTermica(f, 1100, false); await im.decode(); const W = im.width, H = im.height, max = Math.round(W * 265 / 88), src = tela(W, H); const x = src.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const vazia = y => { const d = x.getImageData(0, y, W, 1).data; for (let i = 0; i < d.length; i += 8) if (d[i] < 170) return false; return true; }, P = []; let y = 0; while (y < H) { let b = Math.min(H, y + max); if (b < H) { const z = b; while (b > y + max * 0.7 && !vazia(b)) b--; if (b <= y + max * 0.7) b = z; } P.push([y, b]); y = b; }
    const pg = []; for (let i = 0; i < P.length; i += 2) { const o = tela(W * 2 + 90, Math.round((W * 2 + 90) * 273 / 186)), z = o.getContext('2d'); z.fillStyle = '#fff'; z.fillRect(0, 0, o.width, o.height); P.slice(i, i + 2).forEach(([a, b], k) => z.drawImage(src, 0, a, W, b - a, k * (W + 90), 0, W, b - a)); pg.push(o); } return pg;
  }
  /* junta as fotos, usa as contas da própria fita para corrigir e diz o que ficou em dúvida */
  function juntar(P) {
    const R = { cab: {}, val: {}, sangrias: [], opnf: [], formas: [], duvida: new Set(), fecha: false };
    for (const p of P) {
      for (const k in p.cab) if (p.cab[k] != null && p.cab[k] !== '' && R.cab[k] == null) R.cab[k] = p.cab[k];
      for (const k in p.val) if (p.val[k] != null && (R.val[k] == null || (R.duvida.has(k) && !p.duvida.includes(k)))) { R.val[k] = p.val[k]; R.duvida.delete(k); if (p.duvida.includes(k)) R.duvida.add(k); }
      if (p.sangrias.length > R.sangrias.length) { R.sangrias = p.sangrias.map(x => ({ ...x })); } if (p.sgTotal != null) R.sgTotal = p.sgTotal;
      if (p.opnf.filter(x => x.qtd != null).length > R.opnf.filter(x => x.qtd != null).length || (!R.opnf.length && p.opnf.length)) R.opnf = p.opnf.map(x => ({ ...x }));
      for (const f of p.formas) { const j = R.formas.find(x => f.cod && x.cod ? x.cod === f.cod : x.nome === f.nome); if (!j) R.formas.push({ ...f }); else if (!j.ok && f.ok) Object.assign(j, f); else if (j.qtd == null && f.qtd != null) j.qtd = f.qtd; }
    }
    const v = R.val, tem = k => v[k] != null; 
    const din = R.formas.find(f => f.nome === 'DINHEIRO'); if (din && (!tem('dinheiro') || (R.duvida.has('dinheiro') && din.ok))) { v.dinheiro = din.total; R.duvida.delete('dinheiro'); }
    const sg = r2(R.sangrias.reduce((s, x) => s + (x.valor || 0), 0));
    if (R.sangrias.length && R.sangrias.every(x => x.valor != null) && (!tem('sangrias') || (R.duvida.has('sangrias') && R.sgTotal != null && Math.abs(R.sgTotal - sg) < 0.005))) v.sangrias = sg;
    if (v.retiradas == null && tem('sangrias')) v.retiradas = 0;
    const E = [['suprimento', 1], ['dinheiro', 1], ['trocos', -1], ['sangrias', -1], ['retiradas', -1], ['liquido', -1]], G = [['liquido', 1], ['sf', 1], ['informado', -1]];
    const soma = Q => r2(Q.reduce((s, [k, z]) => s + z * v[k], 0));
    const acerta = Q => { const falta = Q.filter(([k]) => !tem(k)); if (falta.length > 1) return; if (falta.length === 1) { const [k, z] = falta[0]; v[k] = 0; v[k] = r2(-soma(Q) * z); if (k !== 'sf' && v[k] < 0) { v[k] = null; return; } R.duvida.delete(k); return; }
      if (Math.abs(soma(Q)) < 0.005) { Q.forEach(([k]) => R.duvida.delete(k)); return; }
      const d = Q.filter(([k]) => R.duvida.has(k)); if (d.length === 1) { const [k, z] = d[0]; const n = r2(v[k] - soma(Q) * z); if (k === 'sf' || n >= 0) { v[k] = n; R.duvida.delete(k); } } };
    /* dinheiro aparece 2 vezes na fita: usa o que faz a conta fechar */
    if (din && E.every(([k]) => tem(k)) && Math.abs(soma(E)) > 0.004) { const antes = v.dinheiro; v.dinheiro = din.total; if (Math.abs(soma(E)) > 0.004) v.dinheiro = antes; else R.duvida.delete('dinheiro'); }
    acerta(E); acerta(G); acerta(E); acerta(G);
    R.fecha = [...E, ...G].every(([k]) => tem(k)) && Math.abs(soma(E)) < 0.005 && Math.abs(soma(G)) < 0.005;
    if (din && tem('dinheiro') && R.fecha) { din.total = v.dinheiro; din.ok = true; }
    if (R.sangrias.length && tem('sangrias') && Math.abs(sg - v.sangrias) > 0.005) { const d = R.sangrias.filter(x => !x.ok); if (d.length === 1) { d[0].valor = r2((d[0].valor || 0) + v.sangrias - sg); d[0].ok = true; } }
    else R.sangrias.forEach(x => { x.ok = true; });
    R.duvida = [...R.duvida]; return R;
  }
  const aprender = l => (l || []).forEach(x => { const c = Array.isArray(x) ? +x[0] || 0 : 0, n = N(Array.isArray(x) ? x[1] : x); if (n.length < 3) return; const j = c && FORMAS.find(f => f[0] === c); if (j) j[1] = n; else if (!FORMAS.some(f => N(f[1]) === n)) FORMAS.push([c, n]); });
  window.LEITOR = { prepara, lerPdf, verPdf, paraTermica, colunas, textoPdf, aprender, achaForma, BASE: FORMAS.map(f => f.slice()), ler, juntar, preparar: worker, FORMAS, valor, _limpar: limpar, _abrir: abrir };
})();
