/* Prancheta — shell, roteador e tela inicial */
'use strict';
const App = (() => {
  const view = () => document.getElementById('view');
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });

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
    'ajuda': () => Ajuda.render(view()),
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
    const etapas = [
      { ok: !!(cfg.professor && cfg.escola), t: 'Ajustar escola e seu nome', d: 'Saem no cabeçalho de todas as folhas — faça no quadro Configurações aqui embaixo', acao: null },
      { ok: turmas.length > 0 && alunos.length > 0, t: 'Criar a turma e importar os alunos', d: 'Cole a lista de nomes de uma vez — cada aluno ganha um código', acao: '#/turmas' },
      { ok: questoes.length > 0, t: 'Guardar itens no Banco', d: 'Digite questões objetivas ou fotografe folhas de exercício', acao: '#/banco' },
      { ok: provas.length > 0, t: 'Montar a primeira prova', d: 'Escolha itens do Banco e gere as folhas para imprimir', acao: '#/provas' },
      { ok: correcoes.length > 0, t: 'Corrigir o primeiro cartão', d: 'Aponte a câmera e veja a nota cair no Diário sozinha', acao: '#/corrigir' },
    ];
    const tudoPronto = etapas.every((e) => e.ok);

    v.innerHTML = `
      <h1>Olá${cfg.professor ? ', ' + esc(cfg.professor.split(' ')[0]) : ''}!</h1>
      ${!tudoPronto ? `
      <div class="cartao">
        <h2 style="margin-top:0">Primeiros passos</h2>
        <p class="mini" style="margin-top:0">Faça nesta ordem, uma vez só. Cada etapa concluída vira um ✓.</p>
        ${etapas.map((e, i) => e.acao ? `
          <a class="checkline ${e.ok ? 'feita' : ''}" href="${e.acao}">
            <span class="ck">${e.ok ? '✓' : i + 1}</span>
            <span class="cx"><span class="t">${e.t}</span><br><span class="d">${e.d}</span></span>
            <span class="suave">›</span>
          </a>` : `
          <div class="checkline ${e.ok ? 'feita' : ''}" id="ck-cfg" style="cursor:pointer">
            <span class="ck">${e.ok ? '✓' : i + 1}</span>
            <span class="cx"><span class="t">${e.t}</span><br><span class="d">${e.d}</span></span>
            <span class="suave">↓</span>
          </div>`).join('')}
      </div>` : `
      <div class="okbox">🎉 Tudo configurado! O Prancheta está pronto para a rotina: monte provas em <a href="#/provas"><strong>Provas</strong></a>, corrija em <a href="#/corrigir"><strong>Corrigir</strong></a> e acompanhe no <a href="#/diario"><strong>Diário</strong></a>.</div>`}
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
      <div class="hint">📱 <strong>Para usar no celular:</strong> veja <a href="#/ajuda"><strong>Ajuda → Como instalar</strong></a>. Vira um app com ícone próprio e funciona sem internet.</div>
      <div class="cartao" id="cfg-card">
        <h2 style="margin-top:0">Configurações</h2>
        <label>Nome da escola (sai no cabeçalho das provas)</label>
        <input type="text" id="cfg-escola" value="${esc(cfg.escola)}">
        <label>Seu nome</label>
        <input type="text" id="cfg-prof" value="${esc(cfg.professor)}" placeholder="Ex.: Maria">
        <button class="secundario" id="cfg-salvar">Salvar configurações</button>
        <p class="mini" style="margin-top:10px">🔒 Tudo fica guardado somente neste aparelho. Faça backup de tempos em tempos em <strong>Diário → Backup completo</strong>.</p>
      </div>`;
    const ckCfg = document.getElementById('ck-cfg');
    if (ckCfg) ckCfg.onclick = () => document.getElementById('cfg-card').scrollIntoView({ behavior: 'smooth' });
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
    t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#262626;color:#fff;padding:10px 18px;border-radius:999px;font-weight:600;z-index:99;font-size:.9rem;max-width:88vw;text-align:center';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  function iniciar() {
    window.addEventListener('hashchange', ir);
    ir();
  }

  return { iniciar, ir, esc, getCfg, saveCfg, toast, view, get deferredInstall() { return deferredInstall; }, clearInstall() { deferredInstall = null; } };
})();
