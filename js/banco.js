/* Prancheta — Banco de questões (a Memória) */
'use strict';
const Banco = (() => {
  let fotoData = null; // imagem temporária do formulário
  let busca = '';

  async function render(v, filtroTema, formAberto) {
    const questoes = (await DB.all('questoes')).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
    const temas = [...new Set(questoes.map((q) => q.tema).filter(Boolean))];
    const aberto = formAberto !== undefined ? formAberto : questoes.length === 0;
    fotoData = null;

    v.innerHTML = `
      <h1>Banco de questões <span class="mini">(${questoes.length} ${questoes.length === 1 ? 'item' : 'itens'})</span></h1>
      <div class="hint">💡 Aqui ficam guardados <strong>para sempre</strong> seus exercícios e questões. Fotografe uma folha pronta ou digite — depois é só escolher na hora de montar a prova.</div>
      <button id="toggle-form">${aberto ? '▾ Fechar formulário' : '＋ Guardar novo item'}</button>
      <div class="cartao" id="form-q" style="${aberto ? '' : 'display:none'}">
        <div class="passo"><span class="n">1</span><span class="t">Que tipo de item é?</span></div>
        <div class="chips" id="tipo-chips">
          <span class="chip on" data-tipo="objetiva">✍️ Objetiva (A–E) — vai ao cartão-resposta</span>
          <span class="chip" data-tipo="foto">📷 Foto de folha/exercício</span>
        </div>
        <div id="foto-area" style="display:none">
          <label>Foto da folha</label>
          <input type="file" id="foto-input" accept="image/*" capture="environment" style="margin-bottom:10px">
          <div id="foto-prev"></div>
          <p class="dica">Fotografe bem de frente, com boa luz. O app ajusta o tamanho sozinho.</p>
        </div>
        <div class="passo"><span class="n">2</span><span class="t">Conteúdo</span></div>
        <label>Enunciado</label>
        <textarea id="q-enun" placeholder="Texto da questão (item em foto: pode deixar em branco)"></textarea>
        <div id="alts-area">
          <label>Alternativas (deixe em branco as que não existirem)</label>
          ${['A', 'B', 'C', 'D', 'E'].map((l) => `
            <input type="text" id="alt-${l}" placeholder="Alternativa ${l}">`).join('')}
        </div>
        <div class="passo"><span class="n">3</span><span class="t">Organização (para achar fácil depois)</span></div>
        <label>Tema / assunto</label>
        <input type="text" id="q-tema" placeholder="Ex.: Perspectiva isométrica">
        <label>Dificuldade</label>
        <div class="chips" id="dif-chips">
          <span class="chip" data-dif="fácil">fácil</span>
          <span class="chip on" data-dif="média">média</span>
          <span class="chip" data-dif="difícil">difícil</span>
        </div>
        <div id="gabarito-passo">
          <div class="passo"><span class="n">4</span><span class="t">Qual a resposta certa?</span></div>
          <div class="chips" id="correta-chips">
            ${['A', 'B', 'C', 'D', 'E'].map((l, i) => `<span class="chip ${i === 0 ? 'on' : ''}" data-c="${l}">${l}</span>`).join('')}
            <span class="chip" data-c="">sem gabarito (correção manual)</span>
          </div>
        </div>
        <div class="passo"><span class="n">5</span><span class="t">Guardar</span></div>
        <button id="salvar-q">Guardar no Banco ✓</button>
      </div>

      ${questoes.length ? `
      <input type="text" id="busca" placeholder="🔎 Buscar no banco (texto ou tema)…" value="${App.esc(busca)}">
      ${temas.length ? `<div class="chips" id="filtro-chips">
        <span class="chip ${!filtroTema ? 'on' : ''}" data-f="">Todos</span>
        ${temas.map((t) => `<span class="chip ${filtroTema === t ? 'on' : ''}" data-f="${App.esc(t)}">${App.esc(t)}</span>`).join('')}
      </div>` : ''}
      <div class="lista" id="lista-q"></div>` : `
      <div class="vazio">Nada por aqui ainda.<br>👆 Comece guardando o primeiro item no formulário acima.</div>`}`;

    function desenharLista() {
      const el = document.getElementById('lista-q');
      if (!el) return;
      const termo = busca.toLowerCase();
      const lista = questoes
        .filter((q) => !filtroTema || q.tema === filtroTema)
        .filter((q) => !termo || (q.enunciado || '').toLowerCase().includes(termo) || (q.tema || '').toLowerCase().includes(termo));
      el.innerHTML = lista.length === 0
        ? '<div class="vazio">Nenhum item encontrado com esse filtro.</div>'
        : lista.map((q) => `<div class="linha">
          ${q.imagem ? `<img src="${q.imagem}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--linha)">` : '<span style="font-size:1.4rem">📄</span>'}
          <div class="crescer">
            <div class="titulo">${App.esc((q.enunciado || '(item em foto)').slice(0, 80))}</div>
            <div class="sub">
              <span class="etiqueta">${q.tipo === 'foto' ? 'foto' : 'objetiva'}</span>
              ${q.tema ? `<span class="etiqueta verde">${App.esc(q.tema)}</span>` : ''}
              ${q.dificuldade ? `<span class="etiqueta ambar">${q.dificuldade}</span>` : ''}
              ${q.correta ? `gabarito: ${q.correta}` : 'correção manual'}
            </div>
          </div>
          <button class="perigo" data-del="${q.id}" style="padding:7px 12px" title="Remover">✕</button>
        </div>`).join('');
      el.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Remover este item do Banco?')) return;
          await DB.del('questoes', b.dataset.del);
          render(v, filtroTema, false);
        };
      });
    }
    desenharLista();

    document.getElementById('busca') && (document.getElementById('busca').oninput = (e) => {
      busca = e.target.value;
      desenharLista();
    });

    document.getElementById('toggle-form').onclick = () => {
      const f = document.getElementById('form-q');
      const abertoAgora = f.style.display !== 'none';
      f.style.display = abertoAgora ? 'none' : 'block';
      document.getElementById('toggle-form').textContent = abertoAgora ? '＋ Guardar novo item' : '▾ Fechar formulário';
      if (!abertoAgora) f.scrollIntoView({ behavior: 'smooth' });
    };

    let tipo = 'objetiva';
    const chips = (id, attr, cb) => {
      document.getElementById(id).querySelectorAll('.chip').forEach((c) => {
        c.onclick = () => {
          document.getElementById(id).querySelectorAll('.chip').forEach((x) => x.classList.remove('on'));
          c.classList.add('on');
          cb(c.dataset[attr]);
        };
      });
    };
    chips('tipo-chips', 'tipo', (t) => {
      tipo = t;
      document.getElementById('foto-area').style.display = t === 'foto' ? 'block' : 'none';
      document.getElementById('alts-area').style.display = t === 'objetiva' ? 'block' : 'none';
      document.getElementById('gabarito-passo').style.display = t === 'objetiva' ? 'block' : 'none';
    });
    let dificuldade = 'média', correta = 'A';
    chips('dif-chips', 'dif', (d) => { dificuldade = d; });
    chips('correta-chips', 'c', (c) => { correta = c; });

    document.getElementById('foto-input').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1400, escala = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * escala); cv.height = Math.round(img.height * escala);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          fotoData = cv.toDataURL('image/jpeg', 0.82);
          document.getElementById('foto-prev').innerHTML =
            `<img src="${fotoData}" style="max-width:100%;border-radius:10px;border:1px solid var(--linha)">`;
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
    };

    document.getElementById('salvar-q').onclick = async () => {
      const enun = document.getElementById('q-enun').value.trim();
      const tema = document.getElementById('q-tema').value.trim();
      if (tipo === 'foto' && !fotoData) return App.toast('Tire ou escolha a foto da folha');
      if (tipo === 'objetiva' && !enun) return App.toast('Escreva o enunciado');
      const alternativas = tipo === 'objetiva'
        ? ['A', 'B', 'C', 'D', 'E'].map((l) => document.getElementById('alt-' + l).value.trim())
        : [];
      await DB.put('questoes', {
        id: uid(), tipo, tema, dificuldade, enunciado: enun, alternativas,
        correta: tipo === 'objetiva' ? correta : '',
        imagem: tipo === 'foto' ? fotoData : null,
        criadaEm: new Date().toISOString(),
      });
      App.toast('Guardado no Banco ✓');
      busca = '';
      render(v, filtroTema, false);
    };

    const fc = document.getElementById('filtro-chips');
    if (fc) fc.querySelectorAll('.chip').forEach((c) => {
      c.onclick = () => { busca = ''; render(v, c.dataset.f || null, false); };
    });
  }

  return { render };
})();
