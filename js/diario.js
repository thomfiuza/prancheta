/* Prancheta — Diário: notas por turma, exportação CSV e backup completo */
'use strict';
const Diario = (() => {

  async function csv(turmaId) {
    const [correcoes, provas, alunos, turmas] = await Promise.all([
      DB.all('correcoes'), DB.all('provas'), DB.all('alunos'), DB.all('turmas'),
    ]);
    const linhas = [['Turma', 'Aluno', 'Codigo', 'Prova', 'Data', 'Nota', 'Acertos', 'Questoes', 'Observacoes'].join(';')];
    correcoes
      .filter((c) => {
        const a = alunos.find((x) => x.id === c.alunoId);
        return a && a.turmaId === turmaId;
      })
      .forEach((c) => {
        const a = alunos.find((x) => x.id === c.alunoId);
        const p = provas.find((x) => x.id === c.provaId);
        const t = turmas.find((x) => x.id === turmaId);
        linhas.push([
          t ? t.nome : '', a.nome, String(a.codigo).padStart(3, '0'),
          p ? p.titulo : '', p ? p.data : '',
          String(c.nota).replace('.', ','), c.acertos, c.total,
          (c.flags || []).join(' | '),
        ].map((s) => `"${String(s).replace(/"/g, '""')}"`).join(';'));
      });
    return '﻿' + linhas.join('\r\n');
  }

  function baixar(nomeArq, conteudo, tipo) {
    const blob = new Blob([conteudo], { type: tipo || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArq;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async function render(v) {
    const [turmas, alunos, provas, correcoes] = await Promise.all([
      DB.all('turmas'), DB.all('alunos'), DB.all('provas'), DB.all('correcoes'),
    ]);
    v.innerHTML = `
      <h1>Diário</h1>
      ${turmas.length === 0 ? '<div class="aviso">Crie uma turma primeiro, em <a href="#/turmas">Turmas</a>.</div>' : `
      <label>Turma</label>
      <select id="sel-turma">${turmas.map((t) => `<option value="${t.id}">${App.esc(t.nome)}</option>`).join('')}</select>
      <div id="matriz"></div>
      <div class="cartao">
        <h2 style="margin-top:0">Exportar e backup</h2>
        <div class="botao-linha">
          <button class="secundario" id="exp-csv">⬇️ Notas em planilha (CSV)</button>
          <button class="secundario" id="exp-json">💾 Backup completo</button>
        </div>
        <div class="botao-linha">
          <label class="botao secundario" style="cursor:pointer">📥 Restaurar backup
            <input type="file" id="imp-json" accept="application/json" style="display:none">
          </label>
        </div>
        <p class="mini">O backup guarda TUDO (turmas, banco, provas e notas) num arquivo só. Guarde uma cópia no computador de tempos em tempos.</p>
      </div>`}`;

    if (!turmas.length) return;
    const sel = document.getElementById('sel-turma');
    sel.onchange = () => desenharMatriz(sel.value);
    desenharMatriz(sel.value);

    async function desenharMatriz(turmaId) {
      const alunosT = alunos.filter((a) => a.turmaId === turmaId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const provasT = provas.filter((p) => p.turmaId === turmaId).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
      const box = document.getElementById('matriz');
      if (!provasT.length) { box.innerHTML = '<p class="suave">Nenhuma prova aplicada nesta turma ainda.</p>'; return; }
      box.innerHTML = `<div class="tabela-env"><table>
        <tr><th>Aluno</th>${provasT.map((p) => `<th>${App.esc(p.titulo.slice(0, 18))}</th>`).join('')}</tr>
        ${alunosT.map((a) => `<tr>
          <td>${App.esc(a.nome)}</td>
          ${provasT.map((p) => {
            const c = correcoes.find((x) => x.provaId === p.id && x.alunoId === a.id);
            return `<td style="text-align:center">${c ? `<strong>${String(c.nota).replace('.', ',')}</strong>` : '<span class="suave">—</span>'}</td>`;
          }).join('')}
        </tr>`).join('')}
      </table></div>
      <p class="mini">${correcoes.filter((c) => provasT.some((p) => p.id === c.provaId)).length} correção(ões) registradas nesta turma.</p>`;
    }

    document.getElementById('exp-csv').onclick = async () => {
      const t = turmas.find((x) => x.id === sel.value);
      baixar(`notas-${(t ? t.nome : 'turma').replace(/\W+/g, '-').toLowerCase()}.csv`, await csv(sel.value), 'text/csv;charset=utf-8');
      App.toast('Planilha exportada ✓');
    };

    document.getElementById('exp-json').onclick = async () => {
      const dados = {};
      for (const l of ['turmas', 'alunos', 'questoes', 'provas', 'correcoes', 'config']) dados[l] = await DB.all(l);
      const hoje = new Date().toISOString().slice(0, 10);
      baixar(`prancheta-backup-${hoje}.json`, JSON.stringify({ versao: 1, exportadoEm: new Date().toISOString(), dados }, null, 2), 'application/json');
      App.toast('Backup gerado ✓');
    };

    document.getElementById('imp-json').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (!confirm('Restaurar um backup SUBSTITUI todos os dados atuais do app. Continuar?')) return;
      const rd = new FileReader();
      rd.onload = async () => {
        try {
          const obj = JSON.parse(rd.result);
          if (!obj.dados) throw new Error('arquivo inválido');
          for (const l of ['turmas', 'alunos', 'questoes', 'provas', 'correcoes', 'config']) {
            await DB.clear(l);
            if (obj.dados[l] && obj.dados[l].length) await DB.bulkPut(l, obj.dados[l]);
          }
          App.toast('Backup restaurado ✓');
          App.ir();
        } catch (err) {
          alert('Não consegui ler este arquivo de backup: ' + err.message);
        }
      };
      rd.readAsText(f);
    };
  }

  return { render, csv };
})();
