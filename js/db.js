/* Prancheta — camada de dados (IndexedDB, 100% local, sem internet) */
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

  return {
    async put(nomeLoja, valor) { return req((await loja(nomeLoja, 'readwrite')).put(valor)); },
    async bulkPut(nomeLoja, valores) {
      const os = await loja(nomeLoja, 'readwrite');
      valores.forEach((v) => os.put(v));
      return new Promise((res, rej) => {
        os.transaction.oncomplete = () => res();
        os.transaction.onerror = (e) => rej(e.target.error);
      });
    },
    async get(nomeLoja, id) { return req((await loja(nomeLoja, 'readonly')).get(id)); },
    async all(nomeLoja) { return req((await loja(nomeLoja, 'readonly')).getAll()); },
    async del(nomeLoja, id) { return req((await loja(nomeLoja, 'readwrite')).delete(id)); },
    async clear(nomeLoja) { return req((await loja(nomeLoja, 'readwrite')).clear()); },
  };
})();

const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
