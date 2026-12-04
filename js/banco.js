/* Prancheta — Banco de questões (a Memória) */
'use strict';
const Banco = (() => {
  let fotoData = null; // imagem temporária do formulário

  async function render(v, filtroTema) {
    const questoes = (await DB.all('questoes')).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
    const temas = [...new Set(questoes.map((q) => q.tema).filter(Boolean))];
    const lista = filtroTema ? questoes.filter((q) => q.tema === filtroTema) : questoes;

    v.innerHTML = `
      <h1>Banco de questões <span class="mini">(${questoes.length})</span></h1>
      <div class="cartao">
        <h2 style="margin-top:0">Guardar novo item</h2>
        <label>Tipo</label>
        <div class="chips" id="tipo-chips">
          <span class="chip on" data-tipo="objetiva">Objetiva (A–E)</span>
          <span class="chip" data-tipo="foto">Foto de folha/exercício</span>
        </div>
        <div id="foto-area" style="display:none">
          <label>Foto da folha</label>
          <input type="file" id="foto-input" accept="image/*" capture="environment" style="margin-bottom:10px">
          <div id="foto-prev"></div>
          <p class="dica">Fotografe a folha bem de frente, com boa luz. O app ajusta o tamanho sozinho.</p>
        </div>
        <label>Tema / assunto</label>
        <input type="text" id="q-tema" placeholder="Ex.: Perspectiva isométrica">
        <label>Dificuldade</label>
        <div class="chips" id="dif-chips">
          <span class="chip" data-dif="fácil">fácil</span>
          <span class="chip on" data-dif="média">média</span>
          <span class="chip" data-dif="difícil">difícil</span>
        </div>
        <label>Enunciado</label>
        <textarea id="q-enun" placeholder="Texto da questão (na foto, pode deixar em branco)"></textarea>
        <div id="alts-area">
          <label>Alternativas (deixe em branco as que não existirem)</label>
          ${['A', 'B', 'C', 'D', 'E'].map((l) => `
            <input type="text" id="alt-${l}" placeholder="Alternativa ${l}">`).join('')}
          <label>Resposta correta</label>
          <div class="chips" id="correta-chips">
            ${['A', 'B', 'C', 'D', 'E'].map((l, i) => `<span class="chip ${i === 0 ? 'on' : ''}" data-c="${l}">${l}</span>`).join('')}
            <span class="chip" data-c="">sem gabarito (correção manual)</span>
          </div>
        </div>
        <button id="salvar-q">Guardar no Banco</button>
      </div>

      ${temas.length ? `<div class="chips" id="filtro-chips">
        <span class="chip ${!filtroTema ? 'on' : ''}" data-f="">Todos</span>
        ${temas.map((t) => `<span class="chip ${filtroTema === t ? 'on' : ''}" data-f="${App.esc(t)}">${App.esc(t)}</span>`).join('')}
      </div>` : ''}

      <div class="lista">
        ${lista.length === 0 ? '<p class="suave">Nada por aqui ainda. Guarde o primeiro item acima 👆</p>' : ''}
        ${lista.map((q) => `<div class="linha">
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
          <button class="perigo" data-del="${q.id}" style="padding:7px 12px">✕</button>
        </div>`).join('')}
      </div>`;

    fotoData = null;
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
          const max = 1400, esc = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * esc); cv.height = Math.round(img.height * esc);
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
      render(v, filtroTema);
    };

    document.getElementById('filtro-chips')?.querySelectorAll('.chip').forEach((c) => {
      c.onclick = () => render(v, c.dataset.f || null);
    });
    v.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Remover este item do Banco?')) return;
        await DB.del('questoes', b.dataset.del);
        render(v, filtroTema);
      };
    });
  }

  return { render };
})();
