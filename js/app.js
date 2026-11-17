/* Prancheta — shell, roteador e tela inicial */
'use strict';
const App = (() => {
  const view = () => document.getElementById('view');

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function getCfg() {
    const cfg = (await DB.get('config', 'cfg')) || {};
    return {
      id: 'cfg',
      escola: cfg.escola || 'CEFET-MG — Campus Araxá',
      professor: cfg.professor || '',
      nextAlunoCode: cfg.nextAlunoCode || 1,
      nextProvaCode: cfg.nextProvaCode || 1,
    };
  }
  async function saveCfg(cfg) { await DB.put('config', cfg); }

  const rotas = {
    '': renderHome,
    'turmas': () => Turmas.render(view()),
    'turma': (id) => Turmas.renderTurma(view(), id),
    'banco': () => Banco.render(view()),
    'provas': () => Provas.render(view()),
    'prova': (id) => Provas.renderDetalhe(view(), id),
    'imprimir': (id) => Provas.renderImprimir(view(), id),
    'corrigir': (id) => (id ? Corrigir.renderCamera(view(), id) : Corrigir.render(view())),
    'diario': () => Diario.render(view()),
  };

  function ir() {
    const partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const rota = partes[0] || '';
    document.querySelectorAll('#nav a').forEach((a) => {
      a.classList.toggle('ativa', a.dataset.rota === rota || (rota === '' && a.dataset.rota === ''));
    });
    const fn = rotas[rota];
    window.scrollTo(0, 0);
    if (fn) fn(partes[1]);
    else renderHome();
  }

  async function renderHome() {
    const [turmas, alunos, questoes, provas, correcoes, cfg] = await Promise.all([
      DB.all('turmas'), DB.all('alunos'), DB.all('questoes'), DB.all('provas'), DB.all('correcoes'), getCfg(),
    ]);
    const v = view();
    const tudoVazio = !turmas.length && !questoes.length;
    v.innerHTML = `
      <h1>Olá${cfg.professor ? ', ' + esc(cfg.professor.split(' ')[0]) : ''}!</h1>
      ${tudoVazio ? `
      <div class="cartao">
        <h2 style="margin-top:0">Primeiros passos (uma vez só)</h2>
        <ol>
          <li><a href="#/turmas"><strong>Cadastrar turmas e alunos</strong></a> — cole a lista de nomes de uma vez.</li>
          <li><a href="#/banco"><strong>Alimentar o Banco</strong></a> — fotografe suas folhas de exercício ou digite questões.</li>
          <li><a href="#/provas"><strong>Montar a primeira prova</strong></a> — escolha itens do Banco e gere o PDF com cartões-resposta.</li>
          <li><a href="#/corrigir"><strong>Corrigir com a câmera</strong></a> — aponte para cada cartão; a nota cai no Diário sozinha.</li>
        </ol>
      </div>` : ''}
      <div class="grade-cards">
        <div class="cartao tocado" onclick="location.hash='#/turmas'">
          <span class="icone">👥</span><span class="titulo">Turmas</span>
          <div class="desc">${turmas.length} turma(s) · ${alunos.length} aluno(s)</div>
        </div>
        <div class="cartao tocado" onclick="location.hash='#/banco'">
          <span class="icone">🗂️</span><span class="titulo">Banco</span>
          <div class="desc">${questoes.length} item(ns) guardados</div>
        </div>
        <div class="cartao tocado" onclick="location.hash='#/provas'">
          <span class="icone">📝</span><span class="titulo">Provas</span>
          <div class="desc">${provas.length} montada(s)</div>
        </div>
        <div class="cartao tocado" onclick="location.hash='#/corrigir'">
          <span class="icone">📷</span><span class="titulo">Corrigir</span>
          <div class="desc">${correcoes.length} cartão(ões) lidos</div>
        </div>
      </div>
      <div class="cartao">
        <h2 style="margin-top:0">Configurações</h2>
        <label>Nome da escola (sai no cabeçalho das provas)</label>
        <input type="text" id="cfg-escola" value="${esc(cfg.escola)}">
        <label>Seu nome (opcional)</label>
        <input type="text" id="cfg-prof" value="${esc(cfg.professor)}" placeholder="Ex.: Maria">
        <button class="secundario" id="cfg-salvar">Salvar configurações</button>
        <p class="mini" style="margin-top:10px">🔒 Tudo fica guardado somente neste aparelho. Faça backup de tempos em tempos em <strong>Diário → Backup</strong>.</p>
      </div>`;
    document.getElementById('cfg-salvar').onclick = async () => {
      cfg.escola = document.getElementById('cfg-escola').value.trim();
      cfg.professor = document.getElementById('cfg-prof').value.trim();
      await saveCfg(cfg);
      App.toast('Configurações salvas ✓');
      ir();
    };
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#262626;color:#fff;padding:10px 18px;border-radius:999px;font-weight:600;z-index:99;font-size:.9rem';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  function iniciar() {
    window.addEventListener('hashchange', ir);
    ir();
  }

  return { iniciar, ir, esc, getCfg, saveCfg, toast, view };
})();
