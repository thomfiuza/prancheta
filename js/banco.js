/* Prancheta — Banco de questões (a Memória) */
'use strict';
const Banco = (() => {
  let fotoData = null; // imagem temporária do formulário
  let gabaritoData = null; // imagem temporária da resolução (opcional)
  let busca = '';

  /* reduz imagem (padrão: máx. 1400px, JPEG 0.82) — leve para guardar e sincronizar */
  function comprimirImagem(src, max, qualidade) {
    const limite = max || 1400, qual = qualidade || 0.82;
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const escala = Math.min(1, limite / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * escala); cv.height = Math.round(img.height * escala);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', qual));
      };
      img.onerror = () => rej(new Error('imagem ilegível'));
      img.src = src;
    });
  }

  /* PDF: cada página vira um item do banco (foto da página). Retorna os ids criados. */
  async function importarPdf(arq, nome) {
    if (typeof pdfjsLib === 'undefined') throw new Error('leitor de PDF ainda carregando — tente de novo em alguns segundos');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: await arq.arrayBuffer() }).promise;
    const ids = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const pagina = await pdf.getPage(p);
      const vp = pagina.getViewport({ scale: 2 });
      const cv = document.createElement('canvas');
      cv.width = vp.width; cv.height = vp.height;
      await pagina.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      const novoId = uid();
      await DB.put('questoes', {
        id: novoId, tipo: 'foto', tema: nome.slice(0, 40), dificuldade: 'média',
        enunciado: `${nome} — página ${p} de ${pdf.numPages}`, alternativas: [], correta: '',
        imagem: cv.toDataURL('image/jpeg', 0.82), gabaritoImagem: null,
        criadaEm: new Date().toISOString(),
      });
      ids.push(novoId);
    }
    return ids;
  }

  /* Gabarito/resolução (PDF ou foto): pareia página a página com os itens recém-importados */
  async function importarGabarito(arq, itemIds) {
    const paginas = [];
    if (/\.pdf$/i.test(arq.name)) {
      if (typeof pdfjsLib === 'undefined') throw new Error('leitor de PDF ainda carregando — tente de novo');
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js';
      const pdf = await pdfjsLib.getDocument({ data: await arq.arrayBuffer() }).promise;
      for (let p = 1; p <= pdf.numPages; p++) {
        const pagina = await pdf.getPage(p);
        const vp = pagina.getViewport({ scale: 2 });
        const cv = document.createElement('canvas');
        cv.width = vp.width; cv.height = vp.height;
        await pagina.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        paginas.push(cv.toDataURL('image/jpeg', 0.82));
      }
    } else {
      const dataURL = await new Promise((res, rej) => {
        const rd = new FileReader();
        rd.onload = () => res(rd.result);
        rd.onerror = rej;
        rd.readAsDataURL(arq);
      });
      paginas.push(await comprimirImagem(dataURL));
    }
    let n = 0;
    for (let i = 0; i < Math.min(paginas.length, itemIds.length); i++) {
      const item = await DB.get('questoes', itemIds[i]);
      if (!item) continue;
      item.gabaritoImagem = paginas[i];
      await DB.put('questoes', item);
      n++;
    }
    return n;
  }

  /* Word (.docx): o texto vira um item e cada imagem embutida vira um item */
  async function importarDocx(arq, nome) {
    if (typeof mammoth === 'undefined') throw new Error('leitor de Word ainda carregando — tente de novo em alguns segundos');
    const buf = await arq.arrayBuffer();
    let n = 0;
    const texto = ((await mammoth.extractRawText({ arrayBuffer: buf })).value || '').trim();
    if (texto) {
      await DB.put('questoes', {
        id: uid(), tipo: 'foto', tema: nome.slice(0, 40), dificuldade: 'média',
        enunciado: texto, alternativas: [], correta: '', imagem: null,
        criadaEm: new Date().toISOString(),
      });
      n++;
    }
    const html = (await mammoth.convertToHtml({ arrayBuffer: buf })).value || '';
    const div = document.createElement('div');
    div.innerHTML = html;
    const imagens = [...div.querySelectorAll('img')].map((i) => i.src).filter((s) => s.indexOf('data:') === 0);
    for (let i = 0; i < imagens.length; i++) {
      await DB.put('questoes', {
        id: uid(), tipo: 'foto', tema: nome.slice(0, 40), dificuldade: 'média',
        enunciado: `${nome} — imagem ${i + 1}`, alternativas: [], correta: '',
        imagem: await comprimirImagem(imagens[i]), criadaEm: new Date().toISOString(),
      });
      n++;
    }
    if (!n) throw new Error('não encontrei texto nem imagens neste documento');
    return n;
  }

  async function render(v, filtroTema, formAberto, ofertaGabarito) {
    const questoes = (await DB.all('questoes')).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
    const temas = [...new Set(questoes.map((q) => q.tema).filter(Boolean))];
    const aberto = formAberto !== undefined ? formAberto : questoes.length === 0;
    fotoData = null;
    gabaritoData = null;

    v.innerHTML = `
      <h1>Banco de questões <span class="mini">(${questoes.length} ${questoes.length === 1 ? 'item' : 'itens'})</span></h1>
      <div class="hint">💡 Aqui ficam guardados <strong>para sempre</strong> seus exercícios e questões. Fotografe uma folha pronta ou digite — depois é só escolher na hora de montar a prova.</div>
      <div class="botao-linha">
        <button id="toggle-form">${aberto ? '▾ Fechar formulário' : '＋ Guardar novo item'}</button>
        <label class="botao secundario" style="cursor:pointer">📄 Importar PDF/Word
          <input type="file" id="imp-arq" accept=".pdf,.docx,.doc" style="display:none">
        </label>
      </div>
      <p class="mini" style="margin-top:0">Tem prova pronta em <strong>PDF</strong> ou <strong>Word (.docx)</strong>? Importe aqui: cada página vira um item do Banco, pronto para entrar nas próximas provas.</p>
      ${ofertaGabarito && ofertaGabarito.length ? `
      <div class="cartao" style="border:2.5px solid var(--azul)">
        <h2 style="margin-top:0">📎 Tem a prova resolvida (gabarito)?</h2>
        <p class="mini" style="margin-top:0">Você importou <strong>${ofertaGabarito.length} página(s)</strong>. Se tiver a <strong>versão resolvida</strong> (PDF ou foto), importe agora: o app pareia página a página e <strong>mostra o gabarito na tela na hora de corrigir</strong> os desenhos dos alunos.</p>
        <div class="botao-linha">
          <label class="botao" style="cursor:pointer">📎 Importar gabarito agora
            <input type="file" id="imp-gabarito" accept=".pdf,image/*" style="display:none">
          </label>
          <button class="secundario" id="pular-gabarito">Agora não</button>
        </div>
      </div>` : ''}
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
          <label>Foto da resolução/gabarito <span class="suave">(opcional — aparece na hora de corrigir)</span></label>
          <input type="file" id="gabarito-input" accept="image/*" capture="environment" style="margin-bottom:10px">
          <div id="gabarito-prev"></div>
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
              ${q.gabaritoImagem ? '<span class="etiqueta">🗝️ com resolução</span>' : ''}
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

    document.getElementById('foto-input').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => {
        fotoData = await comprimirImagem(rd.result);
        document.getElementById('foto-prev').innerHTML =
          `<img src="${fotoData}" style="max-width:100%;border-radius:10px;border:1px solid var(--linha)">`;
      };
      rd.readAsDataURL(f);
    };

    document.getElementById('imp-arq').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      e.target.value = '';
      const nome = f.name.replace(/\.[^.]+$/, '');
      App.toast('Importando arquivo…');
      try {
        let n, idsPdf = null;
        if (/\.pdf$/i.test(f.name)) { idsPdf = await importarPdf(f, nome); n = idsPdf.length; }
        else if (/\.docx$/i.test(f.name)) n = await importarDocx(f, nome);
        else if (/\.doc$/i.test(f.name)) {
          alert('Este é um Word antigo (.doc). Abra no Word, use "Salvar como" → .docx e importe de novo.');
          return;
        } else {
          App.toast('Formato não reconhecido — use PDF ou Word (.docx)');
          return;
        }
        App.toast(`✓ ${n} item(ns) importados para o Banco`);
        busca = '';
        render(v, nome.slice(0, 40), false, idsPdf);
      } catch (err) {
        console.error(err);
        alert('Não consegui ler este arquivo: ' + ((err && err.message) || err));
      }
    };

    /* oferta de gabarito (aparece logo após importar um PDF de prova) */
    const pg = document.getElementById('pular-gabarito');
    if (pg) pg.onclick = () => render(v, filtroTema, false);
    const ig = document.getElementById('imp-gabarito');
    if (ig) ig.onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      App.toast('Importando gabarito…');
      try {
        const n = await importarGabarito(f, ofertaGabarito);
        App.toast(`✓ Gabarito anexado a ${n} item(ns)`);
      } catch (err) {
        console.error(err);
        alert('Não consegui ler o gabarito: ' + ((err && err.message) || err));
      }
      render(v, filtroTema, false);
    };

    document.getElementById('gabarito-input').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => {
        gabaritoData = await comprimirImagem(rd.result);
        document.getElementById('gabarito-prev').innerHTML =
          `<img src="${gabaritoData}" style="max-width:100%;border-radius:10px;border:1px solid var(--linha)">`;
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
        gabaritoImagem: tipo === 'foto' ? gabaritoData : null,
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

  return { render, comprimirImagem };
})();
