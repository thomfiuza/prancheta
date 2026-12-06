/* Prancheta — sincronização automática pela nuvem (Firebase Firestore)
   Todos os aparelhos que digitam o mesmo "código do espaço" enxergam os
   mesmos dados: mudanças aparecem sozinhas em segundos quando há internet;
   sem internet o app continua funcionando e acerta tudo quando voltar.
   A sincronização por arquivo (Diário) continua disponível como alternativa. */
'use strict';
const Nuvem = (() => {
  const LOJAS = ['turmas', 'alunos', 'questoes', 'provas', 'correcoes'];
  const quando = (r) => (r && (r.atualizadoEm || r.criadaEm)) || '';
  let _fs = null;        // instância do Firestore
  let _espaco = null;    // código do espaço em uso
  let _parar = [];       // funções que cancelam as escutas
  let _conectando = null;
  let _timerAviso = null;
  let _chegou = false;

  /* a nuvem só existe depois que o projeto Firebase é configurado */
  function configurada() {
    return typeof FIREBASE_CONFIG !== 'undefined'
      && FIREBASE_CONFIG.apiKey && String(FIREBASE_CONFIG.apiKey).indexOf('COLE_AQUI') === -1
      && typeof firebase !== 'undefined';
  }

  const base = () => _fs.collection('espacos').doc(_espaco);

  /* ---- ENVIO: gancho chamado pelo DB após gravações/exclusões normais.
     Gravações cruas (raw, vindas da própria nuvem ou de arquivo) não
     disparam o gancho — é isso que impede o "eco" infinito. ---- */
  function gancho(op, loja, dados) {
    if (!_fs || !_espaco || LOJAS.indexOf(loja) === -1) return;
    if (op === 'put') {
      dados.forEach((doc) => {
        base().collection(loja).doc(String(doc.id)).set(doc)
          .catch((e) => console.warn('nuvem: envio falhou', e));
      });
    } else if (op === 'del') {
      dados.forEach((id) => {
        const lapide = { loja, id, em: new Date().toISOString() };
        base().collection(loja).doc(String(id)).delete().catch(() => {});
        base().collection('_lixeira').doc(loja + '__' + id).set(lapide)
          .catch((e) => console.warn('nuvem: envio de lápide falhou', e));
      });
    }
  }

  /* ---- RECEBIMENTO: mescla "quem mudou por último vence" ---- */
  async function aplicar(loja, doc) {
    const local = await DB.get(loja, doc.id);
    if (!local || quando(doc) > quando(local)) { await DB.putRaw(loja, doc); _chegou = true; }
  }

  async function aplicarLapide(t) {
    if (LOJAS.indexOf(t.loja) === -1) return;
    const lix = (await DB.get('config', 'lixeira')) || { id: 'lixeira', itens: [] };
    if (!lix.itens.find((i) => i.loja === t.loja && i.id === t.id)) {
      lix.itens.push(t);
      await DB.putRaw('config', lix);
    }
    const local = await DB.get(t.loja, t.id);
    if (local && quando(local) <= t.em) { await DB.delRaw(t.loja, t.id); _chegou = true; }
  }

  function avisarChegada() {
    if (!_chegou) return;
    _chegou = false;
    clearTimeout(_timerAviso);
    _timerAviso = setTimeout(() => {
      App.toast('☁️ Atualizado com dados de outro aparelho ✓');
      /* não redesenha no meio da digitação nem com a câmera aberta */
      const el = document.activeElement;
      const digitando = el && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(el.tagName) !== -1;
      if (!digitando && !location.hash.startsWith('#/corrigir/')) App.ir();
    }, 700);
  }

  function escutar() {
    LOJAS.forEach((loja) => {
      _parar.push(base().collection(loja).onSnapshot((snap) => {
        const mudancas = snap.docChanges().filter((c) => c.type !== 'removed');
        if (!mudancas.length) return;
        (async () => {
          for (const c of mudancas) await aplicar(loja, c.doc.data());
          avisarChegada();
        })();
      }, (e) => console.warn('nuvem: escuta falhou em', loja, e)));
    });
    _parar.push(base().collection('_lixeira').onSnapshot((snap) => {
      const mudancas = snap.docChanges().filter((c) => c.type !== 'removed');
      if (!mudancas.length) return;
      (async () => {
        for (const c of mudancas) await aplicarLapide(c.doc.data());
        avisarChegada();
      })();
    }, (e) => console.warn('nuvem: escuta de lápides falhou', e)));
  }

  /* envia à nuvem o que ainda não foi (na 1ª conexão do aparelho: tudo) */
  async function enviarPendencias() {
    const cfgN = (await DB.get('config', 'nuvem')) || {};
    const desde = cfgN.ultimoEnvio || '';
    for (const loja of LOJAS) {
      const todos = await DB.all(loja);
      const pendentes = desde ? todos.filter((r) => quando(r) > desde) : todos;
      for (let i = 0; i < pendentes.length; i += 400) {
        const lote = _fs.batch();
        pendentes.slice(i, i + 400).forEach((doc) => lote.set(base().collection(loja).doc(String(doc.id)), doc));
        await lote.commit();
      }
    }
    const lix = (await DB.get('config', 'lixeira')) || { itens: [] };
    const lapides = desde ? lix.itens.filter((t) => t.em > desde) : lix.itens;
    for (const t of lapides) {
      await base().collection(t.loja).doc(String(t.id)).delete().catch(() => {});
      await base().collection('_lixeira').doc(t.loja + '__' + t.id).set(t).catch(() => {});
    }
    await DB.putRaw('config', {
      ...(await DB.get('config', 'nuvem')), id: 'nuvem', ultimoEnvio: new Date().toISOString(),
    });
  }

  async function conectar(codigo) {
    if (!configurada()) throw new Error('a nuvem ainda não foi ativada neste app');
    if (_conectando) return _conectando;
    _conectando = (async () => {
      const cod = String(codigo).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (cod.length < 6) throw new Error('código muito curto — use pelo menos 6 letras/números');
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      const auth = firebase.auth();
      if (!auth.currentUser) await auth.signInAnonymously();
      _fs = firebase.firestore();
      try { await _fs.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* segue online-only */ }
      _espaco = cod;
      DB.aoGravar(gancho);
      await enviarPendencias();
      escutar();
      await DB.putRaw('config', {
        ...(await DB.get('config', 'nuvem')), id: 'nuvem', codigo: cod, conectadoEm: new Date().toISOString(),
      });
      return cod;
    })();
    try { return await _conectando; } finally { _conectando = null; }
  }

  async function desconectar() {
    _parar.forEach((f) => f());
    _parar = [];
    _fs = null;
    _espaco = null;
    DB.aoGravar(null);
    await DB.putRaw('config', { id: 'nuvem' });
  }

  async function estado() {
    const cfgN = await DB.get('config', 'nuvem');
    return {
      ativada: configurada(),
      conectado: !!(_fs && _espaco && cfgN && cfgN.codigo),
      codigo: (cfgN && cfgN.codigo) || '',
    };
  }

  /* reconexão silenciosa na abertura do app */
  async function iniciar() {
    if (!configurada()) return;
    try {
      const cfgN = await DB.get('config', 'nuvem');
      if (cfgN && cfgN.codigo) await conectar(cfgN.codigo);
    } catch (e) { console.warn('nuvem: reconexão falhou', e); }
  }

  return { configurada, conectar, desconectar, estado, iniciar };
})();
