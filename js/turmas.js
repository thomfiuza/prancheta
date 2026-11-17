/* Prancheta — turmas e alunos */
'use strict';
const Turmas = (() => {

  async function render(v) {
    const turmas = await DB.all('turmas');
    const alunos = await DB.all('alunos');
    v.innerHTML = `
      <h1>Turmas</h1>
      <div class="cartao">
        <label>Nova turma</label>
        <input type="text" id="nova-turma" placeholder="Ex.: 2º ano Edificações — turma B">
        <button id="add-turma">Criar turma</button>
      </div>
      <div class="hint">💡 Crie uma turma por sala que você atende. Depois, <strong>toque na turma</strong> para colar a lista de alunos de uma vez.</div>
      <div class="lista">
        ${turmas.length === 0 ? '<div class="vazio">Nenhuma turma ainda.<br>👆 Crie a primeira no quadro acima.</div>' : ''}
        ${turmas.map((t) => {
          const n = alunos.filter((a) => a.turmaId === t.id).length;
          return `<div class="linha tocado" style="cursor:pointer" onclick="location.hash='#/turma/${t.id}'">
            <div class="crescer">
              <div class="titulo">${App.esc(t.nome)}</div>
              <div class="sub">${n} aluno(s)</div>
            </div>
            <span>›</span>
          </div>`;
        }).join('')}
      </div>`;
    document.getElementById('add-turma').onclick = async () => {
      const nome = document.getElementById('nova-turma').value.trim();
      if (!nome) return App.toast('Escreva o nome da turma');
      await DB.put('turmas', { id: uid(), nome, criadaEm: new Date().toISOString() });
      App.toast('Turma criada ✓ — agora toque nela para importar os alunos');
      render(v);
    };
  }

  async function renderTurma(v, id) {
    const turma = await DB.get('turmas', id);
    if (!turma) { location.hash = '#/turmas'; return; }
    const alunos = (await DB.all('alunos')).filter((a) => a.turmaId === id)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    v.innerHTML = `
      <p><a href="#/turmas">‹ Turmas</a></p>
      <h1>${App.esc(turma.nome)}</h1>
      <div class="cartao">
        <h2 style="margin-top:0">Adicionar alunos</h2>
        <label>Cole a lista de nomes (um por linha) — pode copiar do diário/planilha</label>
        <textarea id="cola-nomes" placeholder="Ana Beatriz Silva&#10;Bruno Costa&#10;Carla Souza"></textarea>
        <div class="botao-linha">
          <button id="importar">Importar lista</button>
          <button class="secundario" id="add-um">Adicionar um só</button>
        </div>
        <p class="mini">Cada aluno recebe automaticamente um <strong>código de 3 dígitos</strong>, usado no cartão-resposta. Não precisa decorar: o código vai impresso no cartão de cada um.</p>
      </div>
      <h2>${alunos.length} aluno(s)</h2>
      ${alunos.length === 0 ? '<div class="vazio">Cole a lista de nomes acima — pode copiar direto do diário ou da planilha, um nome por linha.<br>Números no começo da linha (1. 2. 3.) são removidos sozinhos.</div>' : ''}
      <div class="lista">
        ${alunos.map((a) => `<div class="linha">
          <span class="etiqueta">#${String(a.codigo).padStart(3, '0')}</span>
          <div class="crescer"><div class="titulo">${App.esc(a.nome)}</div></div>
          <button class="perigo" data-del="${a.id}" style="padding:7px 12px">✕</button>
        </div>`).join('')}
      </div>
      <div class="botao-linha">
        <button class="perigo" id="del-turma">Excluir turma inteira</button>
      </div>`;

    document.getElementById('importar').onclick = async () => {
      const linhas = document.getElementById('cola-nomes').value
        .split('\n').map((s) => s.replace(/^\s*\d+[\s.\-)]+/, '').trim()).filter(Boolean);
      if (!linhas.length) return App.toast('Cole ao menos um nome');
      const cfg = await App.getCfg();
      const novos = linhas.map((nome) => ({
        id: uid(), turmaId: id, nome, codigo: cfg.nextAlunoCode++,
      }));
      await DB.bulkPut('alunos', novos);
      await App.saveCfg(cfg);
      App.toast(`${novos.length} aluno(s) importados ✓`);
      renderTurma(v, id);
    };

    document.getElementById('add-um').onclick = async () => {
      const nome = prompt('Nome do aluno:');
      if (!nome || !nome.trim()) return;
      const cfg = await App.getCfg();
      await DB.put('alunos', { id: uid(), turmaId: id, nome: nome.trim(), codigo: cfg.nextAlunoCode++ });
      await App.saveCfg(cfg);
      renderTurma(v, id);
    };

    v.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Remover este aluno? (as correções já feitas são mantidas)')) return;
        await DB.del('alunos', b.dataset.del);
        renderTurma(v, id);
      };
    });

    document.getElementById('del-turma').onclick = async () => {
      if (!confirm('Excluir a turma e TODOS os alunos? Esta ação não tem volta.')) return;
      for (const a of alunos) await DB.del('alunos', a.id);
      await DB.del('turmas', id);
      location.hash = '#/turmas';
    };
  }

  return { render, renderTurma };
})();
