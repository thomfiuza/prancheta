/* Prancheta — camada de dados (IndexedDB, 100% local, sem internet)
   Toda gravação recebe carimbo de data/hora (atualizadoEm) e toda exclusão
   deixa registro ("lápide") — é isso que permite a sincronização por mudanças
   entre aparelhos sem perder nada. */
'use strict';
const DB = (() => {
  const NOME = 'prancheta-db';
  const VERSAO = 1;
  const LOJAS = ['turmas', 'alunos', 'questoes', 'provas', 'correcoes', 'config'];
  let _db = null;

  function abrir() {
    if (_db) return Promise.resolve(_db);
    return new Promise((res, rej) => {
      const rq = indexedDB.open(NOME, VERSAO);
      rq.onupgradeneeded = (e) => {
        const db = e.target.result;
        LOJAS.forEach((l) => {
          if (!db.objectStoreNames.contains(l)) db.createObjectStore(l, { keyPath: 'id' });
        });
      };
      rq.onsuccess = (e) => { _db = e.target.result; res(_db); };
      rq.onerror = (e) => rej(e.target.error);
    });
  }

  function req(r) {
    return new Promise((res, rej) => {
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  async function loja(nome, modo) {
    const db = await abrir();
    return db.transaction(nome, modo).objectStore(nome);
  }

  const carimbo = (v) => ({ ...v, atualizadoEm: new Date().toISOString() });

  /* gancho disparado após gravações/exclusões NORMAIS (usado pela nuvem).
     Gravações cruas (putRaw/delRaw, vindas de sincronização) não disparam —
     é o que impede o efeito "eco" entre aparelhos. */
  let _aoGravar = null;
  function avisar(op, nomeLoja, dados) {
    if (!_aoGravar || nomeLoja === 'config') return;
    try { _aoGravar(op, nomeLoja, dados); } catch (e) { console.warn(e); }
  }

  /* Exclusões ficam registradas para a sincronização saber o que apagar no outro aparelho */
  async function registrarExclusao(nomeLoja, id) {
    if (nomeLoja === 'config') return;
    const os = await loja('config', 'readwrite');
    const lix = (await req(os.get('lixeira'))) || { id: 'lixeira', itens: [] };
    lix.itens.push({ loja: nomeLoja, id, em: new Date().toISOString() });
    await req(os.put(lix));
  }

  return {
    /* gravação normal (uso do app): carimba a alteração */
    async put(nomeLoja, valor) {
      const v = nomeLoja === 'config' ? valor : carimbo(valor);
      const r = await req((await loja(nomeLoja, 'readwrite')).put(v));
      avisar('put', nomeLoja, [v]);
      return r;
    },
    async bulkPut(nomeLoja, valores) {
      const os = await loja(nomeLoja, 'readwrite');
      const gravados = valores.map((v) => (nomeLoja === 'config' ? v : carimbo(v)));
      gravados.forEach((v) => os.put(v));
      return new Promise((res, rej) => {
        os.transaction.oncomplete = () => { avisar('put', nomeLoja, gravados); res(); };
        os.transaction.onerror = (e) => rej(e.target.error);
      });
    },
    /* gravação crua (importação de sincronização/backup): preserva o carimbo original */
    async putRaw(nomeLoja, valor) { return req((await loja(nomeLoja, 'readwrite')).put(valor)); },
    async bulkPutRaw(nomeLoja, valores) {
      const os = await loja(nomeLoja, 'readwrite');
      valores.forEach((v) => os.put(v));
      return new Promise((res, rej) => {
        os.transaction.oncomplete = () => res();
        os.transaction.onerror = (e) => rej(e.target.error);
      });
    },
    async get(nomeLoja, id) { return req((await loja(nomeLoja, 'readonly')).get(id)); },
    async all(nomeLoja) { return req((await loja(nomeLoja, 'readonly')).getAll()); },
    /* exclusão normal: remove e registra a lápide */
    async del(nomeLoja, id) {
      await req((await loja(nomeLoja, 'readwrite')).delete(id));
      await registrarExclusao(nomeLoja, id);
      avisar('del', nomeLoja, [id]);
    },
    /* exclusão crua (aplicar lápide vinda de outro aparelho): não re-registra */
    async delRaw(nomeLoja, id) { return req((await loja(nomeLoja, 'readwrite')).delete(id)); },
    async clear(nomeLoja) { return req((await loja(nomeLoja, 'readwrite')).clear()); },
    /* registra (ou remove, com null) o gancho pós-gravação — usado pela nuvem */
    aoGravar(fn) { _aoGravar = fn; },
  };
})();

const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
