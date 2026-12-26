/* Arquivos e câmera do PDV Fechamento 1.1.0 – abre ZIP e RAR no aparelho, tira foto sem salvar no celular e fala com o agente de impressão */
(() => {
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Não consegui carregar o leitor do arquivo. Confira a internet.')); document.head.appendChild(s); });
  const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };
  const ext = n => (/\.([a-z0-9]+)$/i.exec(n || '') || [])[1]?.toLowerCase() || '';
  const base = n => String(n || '').split(/[\\/]/).pop();
  async function tipo(f) { const u = new Uint8Array(await f.slice(0, 8).arrayBuffer()), h = String.fromCharCode(...u); if (h.startsWith('%PDF')) return 'pdf'; if (h.startsWith('PK')) return 'zip'; if (h.startsWith('Rar!')) return 'rar'; if (/^image\//.test(f.type) || /^(jpe?g|png|webp|heic|heif)$/.test(ext(f.name))) return 'img'; return ''; }
  /** FileList → só fotos e PDFs (abre ZIP e RAR, até 20 arquivos de dentro). Devolve {itens, ruins}. */
  async function expandir(fs) {
    const itens = []; let ruins = [];
    for (const f of fs) { const t = await tipo(f);
      if (t === 'pdf') itens.push(f.type === 'application/pdf' ? f : new File([f], f.name || 'arquivo.pdf', { type: 'application/pdf' })); else if (t === 'img') itens.push(f);
      else if (t === 'zip' || t === 'rar') { try {
          let L; if (t === 'zip') { if (!window.JSZip) await script('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'); const z = await JSZip.loadAsync(f); L = []; for (const e of Object.values(z.files)) if (!e.dir && MIME[ext(e.name)] && !/__MACOSX/.test(e.name)) { if ((e._data && e._data.uncompressedSize || 0) > 4e7) continue; L.push({ nome: e.name, dados: await e.async('uint8array') }); if (L.length >= 20) break; } }
          else { if (!window.abrirRar) await script(new URL('unrar.js?v=1.1.0', document.baseURI).href); const w = await (await fetch(new URL('unrar.wasm', document.baseURI))).arrayBuffer(); L = await abrirRar(await f.arrayBuffer(), w); }
          const D = L.filter(e => MIME[ext(e.nome)]).slice(0, 20).map(e => new File([e.dados], base(e.nome), { type: MIME[ext(e.nome)] })); if (!D.length) ruins.push(`${f.name}: não tem foto nem PDF dentro`); itens.push(...D);
        } catch (e) { console.error(e); ruins.push(`${f.name}: não consegui abrir (arquivo com senha ou com defeito)`); } }
      else ruins.push(`${f.name}: use foto, PDF, ZIP ou RAR`); }
    return { itens, ruins };
  }
  /** Câmera dentro do app: a foto fica só na memória do app, não vai para a galeria do celular. */
  function camera(varias) {
    return new Promise(async fim => {
      let st = null; const F = []; const o = document.createElement('dialog'); o.className = 'cam';   /* dialog: fica por cima da janela aberta */ o.innerHTML = '<video playsinline muted></video><img hidden alt="Foto tirada"><p class="cam-m">Abrindo a câmera…</p><div class="cam-b"></div>'; document.body.appendChild(o); o.showModal();
      const v = o.querySelector('video'), im = o.querySelector('img'), m = o.querySelector('.cam-m'), B = o.querySelector('.cam-b'); let luz = false;
      o.oncancel = ev => { ev.preventDefault(); sai(F); };
      const sai = r => { if (st) st.getTracks().forEach(t => t.stop()); o.remove(); fim(r); };
      try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } }); } catch (e) { m.textContent = 'Libere a câmera para este site (cadeado ao lado do endereço) e tente de novo.'; B.innerHTML = '<button class="btn">Fechar</button>'; B.firstChild.onclick = () => sai([]); return; }
      v.srcObject = st; await v.play().catch(() => { }); const tk = st.getVideoTracks()[0], cap = tk.getCapabilities ? tk.getCapabilities() : {};
      const vivo = () => { im.hidden = true; v.hidden = false; m.textContent = F.length ? `${F.length} foto(s). Tire a próxima parte.` : 'Chegue perto, com boa luz e o papel esticado.'; B.innerHTML = `<button class="btn alt" data-c="x">${F.length ? 'Pronto' : 'Cancelar'}</button><button class="cam-t" data-c="t" aria-label="Tirar foto"></button>${cap.torch ? '<button class="btn alt" data-c="l">Luz</button>' : '<span></span>'}`;
        B.querySelector('[data-c=x]').onclick = () => sai(F); const l = B.querySelector('[data-c=l]'); if (l) l.onclick = () => { luz = !luz; tk.applyConstraints({ advanced: [{ torch: luz }] }).catch(() => { }); };
        B.querySelector('[data-c=t]').onclick = async ev => { ev.target.disabled = true; let b = null; try { if (window.ImageCapture) b = await Promise.race([new ImageCapture(tk).takePhoto(), new Promise((r, n) => setTimeout(n, 4000))]); } catch (e) { b = null; }
          if (!b) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); }
          if (!b) { vivo(); return; } const u = URL.createObjectURL(b); im.src = u; im.hidden = false; v.hidden = true; m.textContent = 'Dá para ler os números?';
          B.innerHTML = `<button class="btn alt" data-c="n">De novo</button>${varias ? '<button class="btn alt" data-c="m">Usar e tirar outra</button>' : ''}<button class="btn orange" data-c="s">Usar</button>`; const usa = () => { F.push(new File([b], 'foto.jpg', { type: b.type || 'image/jpeg' })); URL.revokeObjectURL(u); };
          B.querySelector('[data-c=n]').onclick = () => { URL.revokeObjectURL(u); vivo(); }; if (varias) B.querySelector('[data-c=m]').onclick = () => { usa(); vivo(); }; B.querySelector('[data-c=s]').onclick = () => { usa(); sai(F); }; }; };
      vivo();
    });
  }
  /* agente de impressão instalado no computador (o mesmo do Banho e do Comanda) */
  const AG = 'http://127.0.0.1:17890';
  async function agente() { try { const c = new AbortController(), t = setTimeout(() => c.abort(), 2500); const r = await (await fetch(AG + '/info', { signal: c.signal, cache: 'no-store' })).json(); clearTimeout(t); return r.ok ? r : null; } catch (e) { return null; } }
  const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  async function imprimir(f, formato, impressora, curto) { const corpo = { app: 'FECHAMENTO', titulo: 'Fechamento B2Click', formato, impressora: impressora || '' }; if (formato === 'A4' && /pdf/i.test(f.type)) corpo.pdf = await b64(f); else corpo.png = await LEITOR.paraTermica(f, formato === 'A4' ? 1600 : 1100, curto && formato !== 'A4'); const r = await (await fetch(AG + '/imprimir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json(); if (!r.ok) throw new Error(r.erro || 'A impressora não respondeu.'); return r; }
  window.ARQ = { expandir, camera, agente, imprimir, b64, ACEITA: 'image/*,application/pdf,.pdf,.zip,.rar' };
})();
