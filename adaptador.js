/* Fechamento de Caixa – adaptador 1.0.1 (12/12/2026)
 * Liga o app ao servidor Google Apps Script (planilha "Fechamento de Caixa – Controle") e ao login único.
 * Oferece ao app as mesmas funções que ele usava no protótipo: db (registros), user, assets (arquivos no Drive),
 * mcp (Teams por webhook) e downloads. Não depende do Claude.
 */
(function () {
  const C = self.APP_CONFIG || {};
  const ESPERA_SYNC = 45000;

  async function api(acao, dados) {
    const s = window.LU && LU.sessao();
    if (!s) throw { code: 'SESSAO', message: 'Entre com o seu código.' };
    let r;
    try { r = await fetch(C.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action: acao, tok: s.tok }, dados || {})) }); }
    catch (e) { throw { code: 'unavailable', message: 'Sem conexão com o servidor. Confira a internet.' }; }
    let j; try { j = await r.json(); } catch (e) { throw { code: 'unavailable', message: 'O servidor respondeu de um jeito inesperado. Tente de novo.' }; }
    if (j && j.erro === 'SESSAO') { try { await LU.expirou(); } catch (e) { } location.reload(); throw { code: 'SESSAO', message: j.msg }; }
    if (!j || j.ok === false) throw { code: (j && j.erro) || 'erro', message: (j && (j.msg || j.erro)) || 'Erro no servidor.' };
    return j;
  }

  /* ---------- registros (espelho local + sincronização) ---------- */
  const cols = {}, ouvintes = {};
  let ate = '', carregado = false, sincronizando = null;
  const mapa = c => cols[c] || (cols[c] = new Map());
  const foto = c => ({ docs: [...mapa(c).entries()].map(([id, x]) => ({ id, data: () => x.data })), metadata: { fromCache: false } });
  const avisa = c => (ouvintes[c] || []).forEach(o => { try { o.cb(foto(c)); } catch (e) { console.error(e); } });

  async function sync() {
    if (sincronizando) return sincronizando;
    sincronizando = (async () => {
      try {
        const j = await api('carregar', ate ? { desde: ate } : {});
        window.FC_INFO = j;
        const mud = new Set();
        if (j.completo) Object.keys(j.docs).forEach(c => { cols[c] = new Map(); mud.add(c); });
        Object.keys(j.docs).forEach(c => j.docs[c].forEach(d => { mapa(c).set(d.id, { data: d.data, v: d.v }); mud.add(c); }));
        (j.apagados || []).forEach(a => { mapa(a.col).delete(a.id); mud.add(a.col); });
        ate = j.ate || ate;
        const primeira = !carregado; carregado = true;
        Object.keys(ouvintes).forEach(c => { if (primeira || mud.has(c)) avisa(c); });
        window.dispatchEvent(new Event('fc-info'));
      } catch (e) {
        if (!carregado) { Object.keys(ouvintes).forEach(c => (ouvintes[c] || []).forEach(o => o.err && o.err(e))); throw e; }
        window.dispatchEvent(new CustomEvent('fc-offline', { detail: e }));
      } finally { sincronizando = null; }
    })();
    return sincronizando;
  }

  let fila = [], envio = null;
  function enfileira(op) {
    fila.push(op);
    if (!envio) envio = Promise.resolve().then(() => { const ops = fila; fila = []; envio = null; return api('salvar', { ops }); });
    return envio;
  }
  const copia = o => JSON.parse(JSON.stringify(o));
  const db = {
    collection: col => ({
      onSnapshot: (cb, err) => { (ouvintes[col] = ouvintes[col] || []).push({ cb, err }); if (carregado) setTimeout(() => cb(foto(col)), 0); return () => { }; },
      doc: id => db.doc(col + '/' + id)
    }),
    doc: path => {
      const i = path.indexOf('/'), col = path.slice(0, i), id = path.slice(i + 1);
      const ref = {
        set: async data => {
          const antes = mapa(col).get(id);
          mapa(col).set(id, { data: copia(data), v: (antes ? antes.v : 0) + 1 }); avisa(col);
          try { await enfileira({ col, id, data }); }
          catch (e) { if (antes) mapa(col).set(id, antes); else mapa(col).delete(id); avisa(col); throw e; }
        },
        update: async data => { const a = mapa(col).get(id); if (!a) throw { code: 'not_found', message: 'Registro não encontrado.' }; return ref.set(Object.assign({}, a.data, data)); },
        delete: async () => {
          const antes = mapa(col).get(id); mapa(col).delete(id); avisa(col);
          try { await enfileira({ col, id, data: null }); }
          catch (e) { if (antes) { mapa(col).set(id, antes); avisa(col); } throw e; }
        }
      };
      return ref;
    },
    batch: () => { const ops = []; return { set: (ref, data) => ops.push(() => ref.set(data)), commit: () => Promise.all(ops.map(f => f())) }; }
  };

  /* ---------- arquivos ---------- */
  const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const deB64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', csv: 'text/csv' };
  const assets = {
    upload: async f => {
      const ext = String(f.name || '').split('.').pop().toLowerCase();
      const mime = f.type || MIME[ext] || 'application/octet-stream';
      const j = await api('arquivoEnviar', { nome: f.name || 'arquivo', mime, b64: b64(await f.arrayBuffer()) });
      return { id: j.id, sizeBytes: j.tamanho };
    },
    delete: id => api('arquivoApagar', { id })
  };
  const cacheArq = new Map();
  async function baixar(id) {
    if (cacheArq.has(id)) return cacheArq.get(id);
    const j = await api('arquivoBaixar', { id });
    const blob = new Blob([deB64(j.b64)], { type: j.mime || 'application/octet-stream' });
    const x = { blob, nome: j.nome, url: URL.createObjectURL(blob) }; cacheArq.set(id, x); return x;
  }
  window.FC_BAIXAR = async id => (await baixar(id)).blob.arrayBuffer();
  // links "/_blob/<id>" do app: abrem o arquivo do Drive pelo servidor
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('a[href^="/_blob/"]'); if (!a) return;
    ev.preventDefault();
    const id = decodeURIComponent(a.getAttribute('href').slice(7));
    const w = window.open('', '_blank'); if (w) w.document.write('<p style="font:16px sans-serif">Abrindo o arquivo…</p>');
    baixar(id).then(x => { if (w) w.location.href = x.url; else location.href = x.url; })
      .catch(e => { if (w) w.close(); alertaToast(e.message || 'Não consegui abrir o arquivo.'); });
  }, true);
  function alertaToast(m) { const t = document.getElementById('toast'); if (t) { t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 4000); } }

  /* ---------- Teams (webhook do Power Automate, pelo servidor) ---------- */
  const mcp = {
    callTool: async (servidor, ferramenta, a) => {
      const destino = a && a.chatId === '48:notes' ? 'eu' : 'grupo';
      const titulo = String((a && a.body) || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      try { return await api('teams', { destino, html: a.body, titulo }); }
      catch (e) { throw { code: e.code === 'TEAMS_SEM_WEBHOOK' ? 'sem_webhook' : (e.code || 'erro'), message: e.message }; }
    }
  };

  /* ---------- download ---------- */
  const downloads = {
    save: async ({ filename, data }) => {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    }
  };

  const user = {
    canEdit: async () => { const p = (window.FC_INFO || {}).pessoa || {}; return !!(p.gerente || p.admin); },
    can: async () => { const p = (window.FC_INFO || {}).pessoa || {}; return p.edita !== false; }
  };

  window.claude = { use: async n => ({ db, user, assets, mcp, downloads })[n] || null };
  window.FC_API = api;
  window.FC_SYNC = sync;

  /* ---------- login e início ---------- */
  window.FC_INICIAR = async function () {
    LU.config({ app: 'fechamento', nome: 'Conferência de Caixas', servidor: C.API_URL, aoSair: () => { }, aoMudar: () => location.reload() });
    const s = LU.sessao() || await LU.entrar();
    if (!s) return false;
    await sync();
    setInterval(() => { if (document.visibilityState === 'visible') sync(); }, ESPERA_SYNC);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
    window.addEventListener('online', () => sync());
    return true;
  };
})();
