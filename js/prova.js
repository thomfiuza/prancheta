/* Prancheta — provas: montar a partir do Banco, imprimir (PDF via impressora) e gabarito */
'use strict';
const Grading = (() => {
  /* Nota 0–10: objetivas (certo/errado por peso) + práticas (nota 0–10 dada
     pela professora, peso a peso). Prática em branco fica de fora da conta
     e é devolvida em "pendentes" — a nota final espera por ela. */
  function nota(prova, respostas, praticasNotas) {
    let somaPesos = 0, somaPontos = 0, acertos = 0;
    prova.cardItens.forEach((item, i) => {
      const peso = item.peso || 1;
      somaPesos += peso;
      if (respostas[i] && respostas[i] === item.correta) { somaPontos += peso; acertos++; }
    });
    let pendentes = 0;
    (prova.praticas || []).forEach((item) => {
      const n = praticasNotas ? praticasNotas[item.questaoId] : null;
      if (n === null || n === undefined || n === '') { pendentes++; return; }
      const peso = item.peso || 1;
      somaPesos += peso;
      somaPontos += peso * Math.max(0, Math.min(10, Number(n))) / 10;
    });
    const valor = somaPesos ? Math.round((somaPontos / somaPesos) * 100) / 10 : 0;
    return { acertos, total: prova.cardItens.length, nota: Math.min(10, valor), pendentes };
  }
  return { nota };
})();

const Provas = (() => {
  let selecao = []; // questões escolhidas no construtor

  async function render(v) {
    const provas = (await DB.all('provas')).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
    const turmas = await DB.all('turmas');
    const correcoes = await DB.all('correcoes');
    const alunos = await DB.all('alunos');
    v.innerHTML = `
      <h1>Provas e atividades</h1>
      <div class="botao-linha"><button id="nova">+ Montar nova prova</button></div>
      <div class="lista">
        ${provas.length === 0 ? '<p class="suave">Nenhuma prova montada ainda.</p>' : ''}
        ${provas.map((p) => {
          const t = turmas.find((x) => x.id === p.turmaId);
          const totalAlunos = alunos.filter((a) => a.turmaId === p.turmaId).length;
          const lidas = correcoes.filter((c) => c.provaId === p.id).length;
          return `<div class="linha tocado" style="cursor:pointer" onclick="location.hash='#/prova/${p.id}'">
            <div class="crescer">
              <div class="titulo">${App.esc(p.titulo)}</div>
              <div class="sub">${t ? App.esc(t.nome) : '—'} · ${p.data || 'sem data'} · código ${String(p.code).padStart(2, '0')}</div>
              <div class="sub">
                <span class="etiqueta">${p.cardItens.length} objetivas</span>
                ${p.praticas.length ? `<span class="etiqueta ambar">${p.praticas.length} práticas (correção manual)</span>` : ''}
                <span class="etiqueta verde">${lidas}/${totalAlunos} corrigidas</span>
              </div>
            </div><span>›</span>
          </div>`;
        }).join('')}
      </div>`;
    document.getElementById('nova').onclick = () => renderConstrutor(v);
  }

  async function renderConstrutor(v) {
    const turmas = await DB.all('turmas');
    const questoes = (await DB.all('questoes')).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
    selecao = [];
    if (!turmas.length) { v.innerHTML = '<div class="aviso">Crie uma turma primeiro, em <a href="#/turmas">Turmas</a>.</div>'; return; }
    if (!questoes.length) { v.innerHTML = '<div class="aviso">O Banco está vazio. Guarde itens em <a href="#/banco">Banco</a> primeiro.</div>'; return; }

    v.innerHTML = `
      <p><a href="#/provas">‹ Provas</a></p>
      <h1>Montar nova prova</h1>
      <div class="cartao">
        <div class="passo" style="margin-top:0"><span class="n">1</span><span class="t">Dados da prova</span></div>
        <label>Título</label>
        <input type="text" id="p-titulo" placeholder="Ex.: Avaliação 1 — Perspectiva e Cotagem">
        <label>Turma</label>
        <select id="p-turma">${turmas.map((t) => `<option value="${t.id}">${App.esc(t.nome)}</option>`).join('')}</select>
        <label>Data de aplicação</label>
        <input type="date" id="p-data">
      </div>
      <div class="cartao">
        <div class="passo" style="margin-top:0"><span class="n">2</span><span class="t">Escolher os itens do Banco</span></div>
        <p class="mini" style="margin-top:0">Toque para incluir, na ordem desejada. Itens com gabarito viram questões do cartão-resposta; os demais ficam na Parte 2 (correção manual).</p>
        <div class="lista" id="picker">
          ${questoes.map((q) => `<div class="linha tocado" data-q="${q.id}" style="cursor:pointer">
            ${q.imagem ? `<img src="${q.imagem}" style="width:44px;height:44px;object-fit:cover;border-radius:8px">` : '<span>📄</span>'}
            <div class="crescer">
              <div class="titulo">${App.esc((q.enunciado || '(item em foto)').slice(0, 70))}</div>
              <div class="sub">${q.tema ? App.esc(q.tema) + ' · ' : ''}${q.correta ? 'objetiva (gabarito ' + q.correta + ')' : 'correção manual'}</div>
            </div>
            <span class="escolha"></span>
          </div>`).join('')}
        </div>
      </div>
      <div class="cartao" id="resumo-sel" style="display:none">
        <div class="passo" style="margin-top:0"><span class="n">3</span><span class="t">Revisar, dar pesos e salvar</span></div>
        <p class="mini" id="sel-count" style="margin-top:0"></p>
        <div id="sel-lista"></div>
        <label style="margin-top:10px">Critérios de desconto da correção manual (opcional)</label>
        <textarea id="p-criterios" rows="3" placeholder="Um por linha, com o desconto no fim. Ex.:&#10;sem escala −2&#10;faltou cotagem −1&#10;traço fraco −0,5"></textarea>
        <p class="mini" style="margin-top:2px">Na correção, a nota do item começa em 10 e cada critério marcado desconta o valor indicado. Você sempre pode ajustar a nota final — quem decide é você.</p>
        <div class="botao-linha"><button id="salvar-prova">Salvar prova ✓</button></div>
      </div>`;

    const picker = document.getElementById('picker');
    picker.querySelectorAll('[data-q]').forEach((linha) => {
      linha.onclick = () => {
        const id = linha.dataset.q;
        const idx = selecao.indexOf(id);
        if (idx >= 0) { selecao.splice(idx, 1); linha.style.outline = ''; linha.querySelector('.escolha').textContent = ''; }
        else { selecao.push(id); linha.style.outline = '2.5px solid var(--azul)'; linha.querySelector('.escolha').textContent = '✓'; }
        atualizarResumo(questoes);
      };
    });

    function atualizarResumo(questoes) {
      const box = document.getElementById('resumo-sel');
      const nObj = selecao.filter((id) => { const q = questoes.find((x) => x.id === id); return q && q.correta; }).length;
      document.getElementById('sel-count').textContent = selecao.length
        ? `${selecao.length} item(ns): ${nObj} objetiva(s) no cartão · ${selecao.length - nObj} de correção manual`
        : '';
      document.getElementById('sel-lista').innerHTML = selecao.map((id, i) => {
        const q = questoes.find((x) => x.id === id);
        return `<div class="linha">
          <span class="etiqueta">${i + 1}</span>
          <div class="crescer"><div class="titulo">${App.esc((q.enunciado || '(foto)').slice(0, 60))}</div>
          <div class="sub">${q.correta ? 'vai ao cartão-resposta' : 'correção manual (não vai ao cartão)'}</div></div>
          <input type="number" min="1" max="10" value="1" data-peso="${id}" style="width:70px;margin:0" title="peso">
        </div>`;
      }).join('');
      box.style.display = selecao.length ? 'block' : 'none';
    }

    document.getElementById('salvar-prova').onclick = async () => {
      const titulo = document.getElementById('p-titulo').value.trim();
      if (!titulo) return App.toast('Dê um título à prova');
      if (!selecao.length) return App.toast('Escolha ao menos um item');
      const pesos = {};
      document.querySelectorAll('[data-peso]').forEach((i) => { pesos[i.dataset.peso] = Math.max(1, parseInt(i.value, 10) || 1); });
      const itens = selecao.map((id) => {
        const q = questoes.find((x) => x.id === id);
        return { questaoId: id, peso: pesos[id] || 1, correta: q.correta || '' };
      });
      const cfg = await App.getCfg();
      const prova = {
        id: uid(), titulo,
        turmaId: document.getElementById('p-turma').value,
        data: document.getElementById('p-data').value || '',
        itens: selecao.map((id) => ({ questaoId: id, peso: pesos[id] || 1 })),
        cardItens: itens.filter((i) => i.correta),
        praticas: itens.filter((i) => !i.correta),
        criterios: lerCriterios((document.getElementById('p-criterios') || {}).value),
        code: cfg.nextProvaCode % 100,
        criadaEm: new Date().toISOString(),
      };
      cfg.nextProvaCode = (cfg.nextProvaCode + 1) % 100 || 1;
      await App.saveCfg(cfg);
      await DB.put('provas', prova);
      App.toast('Prova salva ✓');
      location.hash = '#/prova/' + prova.id;
    };
  }

  /* "sem escala −2" / "faltou cotagem: 0,5" → { rotulo, desconto } */
  function lerCriterios(txt) {
    return (txt || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12).map((l) => {
      const m = l.match(/^(.*?)[−\-–:]\s*(\d+(?:[.,]\d+)?)\s*$/);
      if (!m || !m[1].trim()) return { rotulo: l.replace(/^[−\-•*·]\s*/, ''), desconto: 1 };
      return { rotulo: m[1].replace(/^[−\-•*·]\s*/, '').trim(), desconto: Math.max(0, Number(m[2].replace(',', '.'))) || 1 };
    });
  }

  async function renderDetalhe(v, id) {
    const [prova, questoes, turma] = await Promise.all([
      DB.get('provas', id), DB.all('questoes'), DB.all('turmas'),
    ]);
    if (!prova) { location.hash = '#/provas'; return; }
    const t = turma.find((x) => x.id === prova.turmaId);
    const alunos = (await DB.all('alunos')).filter((a) => a.turmaId === prova.turmaId);
    const corrigidas = (await DB.all('correcoes')).filter((c) => c.provaId === id).length;
    v.innerHTML = `
      <p><a href="#/provas">‹ Provas</a></p>
      <h1>${App.esc(prova.titulo)}</h1>
      <div class="cartao">
        <div class="sub suave">${t ? App.esc(t.nome) : ''} · ${prova.data || 'sem data'} · código da prova <strong>${String(prova.code).padStart(2, '0')}</strong></div>
        <p>${prova.cardItens.length} questão(ões) objetivas no cartão-resposta${prova.praticas.length ? ` · ${prova.praticas.length} item(ns) de correção manual` : ''}</p>
        <p>${alunos.length} aluno(s) na turma — um cartão personalizado será gerado para cada um.</p>
        <div class="botao-linha">
          <button id="btn-imprimir">🖨️ Gerar folhas para imprimir</button>
          <a class="botao secundario" href="#/corrigir/${prova.id}">📷 Corrigir com a câmera</a>
          <button class="perigo" id="del-prova">Excluir</button>
        </div>
      </div>
      <div class="cartao">
        <h2 style="margin-top:0">Fluxo desta prova</h2>
        <a class="checkline" href="#/imprimir/${prova.id}">
          <span class="ck">1</span>
          <span class="cx"><span class="t">Imprimir as folhas</span><br><span class="d">1 prova + ${alunos.length} cartões personalizados</span></span>
          <span class="suave">›</span>
        </a>
        <div class="checkline">
          <span class="ck">2</span>
          <span class="cx"><span class="t">Aplicar em sala</span><br><span class="d">Em papel, como sempre — o app descansa</span></span>
        </div>
        <a class="checkline ${corrigidas ? 'feita' : ''}" href="#/corrigir/${prova.id}">
          <span class="ck">${corrigidas >= alunos.length && alunos.length ? '✓' : 3}</span>
          <span class="cx"><span class="t">Corrigir os cartões</span><br><span class="d">${corrigidas}/${alunos.length} lidos até agora</span></span>
          <span class="suave">›</span>
        </a>
        <a class="checkline" href="#/diario">
          <span class="ck">4</span>
          <span class="cx"><span class="t">Conferir no Diário</span><br><span class="d">Notas por aluno e exportação da planilha</span></span>
          <span class="suave">›</span>
        </a>
      </div>
      <h2>Gabarito da parte objetiva</h2>
      <div class="tabela-env"><table>
        <tr><th>Questão</th><th>Resposta</th><th>Peso</th></tr>
        ${prova.cardItens.map((it, i) => `<tr><td>${i + 1}</td><td><strong>${it.correta}</strong></td><td>${it.peso}</td></tr>`).join('')}
      </table></div>
      ${prova.praticas.length ? `<div class="aviso">Itens de correção manual: ${prova.praticas.map((p) => {
        const q = questoes.find((x) => x.id === p.questaoId);
        return App.esc((q && q.enunciado || '(foto)').slice(0, 40)) + (q && q.gabaritoImagem ? ' 🗝️' : '');
      }).join(' · ')}<br><span class="mini">🗝️ = com resolução anexada — ela aparece na tela na hora de corrigir, para comparar com o desenho do aluno.</span></div>` : ''}`;
    document.getElementById('btn-imprimir').onclick = () => { location.hash = '#/imprimir/' + prova.id; };
    document.getElementById('del-prova').onclick = async () => {
      if (!confirm('Excluir esta prova? As correções já feitas serão mantidas no Diário.')) return;
      await DB.del('provas', id);
      location.hash = '#/provas';
    };
  }

  /* Tela de impressão: prova + um cartão-resposta por aluno (SVG vetorial). */
  async function renderImprimir(v, id) {
    const [prova, questoes, turmas, cfg] = await Promise.all([
      DB.get('provas', id), DB.all('questoes'), DB.all('turmas'), App.getCfg(),
    ]);
    if (!prova) { location.hash = '#/provas'; return; }
    const t = turmas.find((x) => x.id === prova.turmaId);
    const alunos = (await DB.all('alunos'))
      .filter((a) => a.turmaId === prova.turmaId)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (!alunos.length) { v.innerHTML = '<div class="aviso">A turma não tem alunos. <a href="#/turmas">Adicionar alunos</a>.</div>'; return; }
    if (prova.cardItens.length > Card.capacidadeMax()) {
      v.innerHTML = `<div class="errobox">Esta prova tem ${prova.cardItens.length} questões objetivas; o cartão comporta até ${Card.capacidadeMax()} nesta versão.</div>`;
      return;
    }
    const dataBR = prova.data ? prova.data.split('-').reverse().join('/') : '';

    let area = document.getElementById('print-area');
    if (!area) {
      area = document.createElement('div');
      area.id = 'print-area';
      area.className = 'area-impressao';
      document.body.appendChild(area);
    }
    const questaoHTML = (it, numero) => {
      const q = questoes.find((x) => x.id === it.questaoId);
      if (!q) return '';
      const letras = ['A', 'B', 'C', 'D', 'E'];
      return `<div class="questao">
        <p><strong>${numero}.</strong> ${App.esc(q.enunciado || '')} ${q.correta ? '' : '<em>(questão prática — correção manual)</em>'}</p>
        ${q.imagem ? `<img src="${q.imagem}" alt="figura da questão">` : ''}
        ${q.correta ? '<ol style="list-style:none;padding-left:8px">' + q.alternativas
          .map((alt, k) => alt ? `<li><strong>${letras[k]})</strong> ${App.esc(alt)}</li>` : '').join('') + '</ol>' : ''}
      </div>`;
    };

    area.innerHTML = `
      <div class="pagina-prova">
        <h1>${App.esc(prova.titulo)}</h1>
        <p>${App.esc(cfg.escola)}${cfg.professor ? ' · Profª. ' + App.esc(cfg.professor) : ''}<br>
        Turma: ${App.esc(t ? t.nome : '')} · Data: ${dataBR || '____/____/______'} · Nome: ______________________________________________</p>
        <hr>
        <h3>Parte 1 — Questões objetivas <span style="font-weight:normal">(responda no cartão-resposta)</span></h3>
        ${prova.cardItens.map((it, i) => questaoHTML(it, i + 1)).join('')}
        ${prova.praticas.length ? `<h3>Parte 2 — Questões práticas <span style="font-weight:normal">(responda nesta folha ou em prancha, conforme combinado em sala)</span></h3>
        ${prova.praticas.map((it, i) => questaoHTML(it, 'P' + (i + 1))).join('')}` : ''}
      </div>
      ${alunos.map((a) => Card.svgCartao({
        titulo: prova.titulo,
        escola: cfg.escola,
        professor: cfg.professor,
        turmaNome: t ? t.nome : '',
        dataProva: dataBR,
        provaCode: prova.code,
        alunoNome: a.nome,
        alunoCode: a.codigo,
        nQuestoes: prova.cardItens.length,
      })).join('')}`;

    v.innerHTML = `
      <p><a href="#/prova/${prova.id}">‹ Voltar à prova</a></p>
      <h1>Folhas prontas para imprimir</h1>
      <div class="okbox">✓ Geradas: <strong>1 prova</strong> + <strong>${alunos.length} cartões-resposta</strong> (um por aluno, já com nome e código).</div>
      <details class="ajuda-bloco">
        <summary>✅ Antes de imprimir, confira</summary>
        <ul style="margin:8px 0 2px">
          <li>Escala em <strong>100%</strong> (nada de "ajustar à página")</li>
          <li>Preto e branco está ótimo; sulfite comum serve</li>
          <li>Os <strong>4 quadrados dos cantos</strong> do cartão precisam sair nítidos</li>
        </ul>
      </details>
      <div class="botao-linha">
        <button id="btn-print">🖨️ Imprimir / salvar PDF</button>
        <button class="secundario" id="btn-preview">👁️ Mostrar/esconder cartão</button>
      </div>
      <p class="mini">Assim fica o cartão do primeiro aluno da lista:</p>
      <div id="preview-card" style="margin-top:6px;max-width:520px;border:1px solid var(--linha);border-radius:10px;overflow:hidden"></div>`;
    const dadosCartao = (a) => ({
      titulo: prova.titulo, escola: cfg.escola, professor: cfg.professor,
      turmaNome: t ? t.nome : '', dataProva: dataBR, provaCode: prova.code,
      alunoNome: a.nome, alunoCode: a.codigo, nQuestoes: prova.cardItens.length,
    });
    document.getElementById('preview-card').innerHTML = Card.svgCartao(dadosCartao(alunos[0]));
    document.getElementById('btn-print').onclick = () => window.print();
    document.getElementById('btn-preview').onclick = () => {
      const pv = document.getElementById('preview-card');
      pv.innerHTML = pv.innerHTML ? '' : Card.svgCartao(dadosCartao(alunos[0]));
    };
  }

  return { render, renderDetalhe, renderImprimir };
})();
