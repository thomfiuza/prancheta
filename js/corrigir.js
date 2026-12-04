/* Prancheta — correção por câmera (o Leitor) */
'use strict';
const Corrigir = (() => {
  let parar = null; // função para encerrar a câmera ao sair da tela

  async function render(v) {
    if (parar) { parar(); parar = null; }
    const provas = (await DB.all('provas')).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
    const turmas = await DB.all('turmas');
    const alunos = await DB.all('alunos');
    const correcoes = await DB.all('correcoes');
    v.innerHTML = `
      <h1>Corrigir com a câmera</h1>
      <p class="suave">Escolha a prova e aponte a câmera para cada cartão-resposta. A nota é registrada no Diário automaticamente.</p>
      <details class="ajuda-bloco">
        <summary>❓ Como funciona a correção</summary>
        <ol class="passos" style="margin-top:10px">
          <li>Abra a prova na lista abaixo e <strong>ligue a câmera</strong>.</li>
          <li>Aponte para o cartão inteiro, com os <strong>4 quadrados dos cantos</strong> visíveis.</li>
          <li>Quando a moldura ficar <strong>verde</strong>, segure firme: a leitura é automática.</li>
          <li>Confira o nome, a nota e os avisos (rasuras) e toque em <strong>Salvar e próximo</strong>.</li>
        </ol>
      </details>
      <div class="lista">
        ${provas.length === 0 ? '<div class="aviso">Monte uma prova primeiro, em <a href="#/provas">Provas</a>.</div>' : ''}
        ${provas.map((p) => {
          if (!p.cardItens.length) return '';
          const t = turmas.find((x) => x.id === p.turmaId);
          const total = alunos.filter((a) => a.turmaId === p.turmaId).length;
          const lidas = correcoes.filter((c) => c.provaId === p.id).length;
          return `<div class="linha tocado" style="cursor:pointer" onclick="location.hash='#/corrigir/${p.id}'">
            <div class="crescer">
              <div class="titulo">${App.esc(p.titulo)}</div>
              <div class="sub">${t ? App.esc(t.nome) : ''} · ${lidas}/${total} cartões lidos</div>
            </div>
            <span class="etiqueta verde">${lidas}/${total}</span>
          </div>`;
        }).join('')}
      </div>`;
  }

  async function renderCamera(v, provaId) {
    const prova = await DB.get('provas', provaId);
    if (!prova) { location.hash = '#/corrigir'; return; }
    const turma = await DB.get('turmas', prova.turmaId);
    const alunos = (await DB.all('alunos')).filter((a) => a.turmaId === prova.turmaId);

    v.innerHTML = `
      <p><a href="#/corrigir">‹ Correções</a></p>
      <h1>${App.esc(prova.titulo)}</h1>
      <p class="mini">Turma: ${App.esc(turma ? turma.nome : '')} · código da prova ${String(prova.code).padStart(2, '0')} · ${prova.cardItens.length} questões</p>
      <details class="ajuda-bloco">
        <summary>❓ Dica rápida</summary>
        <p style="margin:8px 0 4px">Moldura <strong>verde</strong> = cartão reconhecido; segure firme que a leitura acontece sozinha. Sem câmera disponível? Use <em>"Escolher foto do cartão"</em>.</p>
      </details>
      <div class="camara-wrap">
        <video id="cam" autoplay playsinline muted style="display:none"></video>
        <canvas id="overlay" class="overlay"></canvas>
        <div id="cam-msg" style="color:#fff;text-align:center;padding:40px 16px">
          <p>📷 A câmera fica desligada até você tocar no botão.</p>
          <button id="ligar">Ligar câmera</button>
          <p class="mini" style="color:#ccc">ou, se estiver no computador:</p>
          <label class="botao secundario" style="cursor:pointer">Escolher foto do cartão
            <input type="file" id="foto-cartao" accept="image/*" style="display:none">
          </label>
        </div>
      </div>
      <div id="status" class="banner-status procurando" style="display:none"></div>
      <div id="resultado"></div>
      <div class="cartao">
        <div id="progresso"></div>
        <div id="recentes" class="recentes"></div>
      </div>`;

    const video = document.getElementById('cam');
    const overlay = document.getElementById('overlay');
    const status = document.getElementById('status');
    const resultado = document.getElementById('resultado');
    let stream = null, loopId = null, estavel = 0, ultimos = null, ocupado = false;

    async function progresso() {
      const correcoes = (await DB.all('correcoes')).filter((c) => c.provaId === provaId);
      const pct = alunos.length ? Math.round((correcoes.length / alunos.length) * 100) : 0;
      document.getElementById('progresso').innerHTML = `
        <strong>${correcoes.length}/${alunos.length}</strong> cartões corrigidos nesta prova
        <div class="barra"><div style="width:${pct}%"></div></div>`;
    }
    progresso();

    const recentes = [];
    function desenharRecentes() {
      document.getElementById('recentes').innerHTML = recentes.length
        ? recentes.map((r) => `<span class="pill">✓ ${App.esc(r.nome.split(' ')[0])} · ${String(r.nota).replace('.', ',')}</span>`).join('')
        : '';
    }

    document.getElementById('ligar').onclick = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false,
        });
      } catch (e) {
        status.innerHTML = '<span style="color:#f88">Não consegui acessar a câmera. No computador, use "Escolher foto do cartão".</span>';
        return;
      }
      video.srcObject = stream;
      video.style.display = 'block';
      document.getElementById('cam-msg').style.display = 'none';
      video.onloadedmetadata = () => {
        overlay.width = video.videoWidth;
        overlay.height = video.videoHeight;
        iniciarLoop();
      };
    };

    function desenharOverlay(pontos) {
      const c = overlay.getContext('2d');
      c.clearRect(0, 0, overlay.width, overlay.height);
      if (!pontos) return;
      c.strokeStyle = '#22c55e'; c.lineWidth = Math.max(4, overlay.width / 200);
      c.beginPath();
      c.moveTo(pontos[0][0], pontos[0][1]);
      pontos.slice(1).forEach((p) => c.lineTo(p[0], p[1]));
      c.closePath(); c.stroke();
    }

    function setStatus(txt, achou) {
      status.style.display = 'block';
      status.textContent = txt;
      status.className = 'banner-status ' + (achou ? 'achou' : 'procurando');
    }

    const proc = document.createElement('canvas');
    function iniciarLoop() {
      const passo = () => {
        if (!stream) return;
        if (!ocupado && video.videoWidth) {
          const esc = Math.min(1, 560 / video.videoWidth);
          proc.width = Math.round(video.videoWidth * esc);
          proc.height = Math.round(video.videoHeight * esc);
          const c = proc.getContext('2d', { willReadFrequently: true });
          c.drawImage(video, 0, 0, proc.width, proc.height);
          const img = c.getImageData(0, 0, proc.width, proc.height);
          const gray = Vision.cinza(img);
          const det = Vision.detectar(gray, proc.width, proc.height);
          if (det) {
            const fator = video.videoWidth / proc.width;
            const pontos = det.pontos.map(([x, y]) => [x * fator, y * fator]);
            desenharOverlay(pontos);
            const perto = ultimos && pontos.every((p, i) =>
              Math.hypot(p[0] - ultimos[i][0], p[1] - ultimos[i][1]) < video.videoWidth * 0.01);
            estavel = perto ? estavel + 1 : 0;
            ultimos = pontos;
            setStatus(estavel > 1 ? '✅ Cartão firme! Lendo…' : '✅ Cartão encontrado — segure firme', true);
            if (estavel >= 4) { capturar(); return; }
          } else {
            desenharOverlay(null); ultimos = null; estavel = 0;
            setStatus('Aponte para o cartão inteiro, com os 4 quadrados visíveis', false);
          }
        }
        loopId = setTimeout(passo, 180);
      };
      passo();
    }

    function capturar() {
      ocupado = true;
      if (loopId) clearTimeout(loopId);
      const cap = document.createElement('canvas');
      const esc = Math.min(1, 1400 / video.videoWidth);
      cap.width = Math.round(video.videoWidth * esc);
      cap.height = Math.round(video.videoHeight * esc);
      cap.getContext('2d').drawImage(video, 0, 0, cap.width, cap.height);
      processar(cap);
      setTimeout(() => { ocupado = false; if (stream) iniciarLoop(); }, 600);
    }

    document.getElementById('foto-cartao').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const img = new Image();
      img.onload = () => {
        const cap = document.createElement('canvas');
        const esc = Math.min(1, 1400 / Math.max(img.width, img.height));
        cap.width = Math.round(img.width * esc); cap.height = Math.round(img.height * esc);
        cap.getContext('2d').drawImage(img, 0, 0, cap.width, cap.height);
        processar(cap);
      };
      img.src = URL.createObjectURL(f);
    };

    async function processar(canvas) {
      const r = Vision.lerCartao(canvas, prova.cardItens.length);
      if (!r.ok) {
        resultado.innerHTML = `<div class="errobox"><strong>Não consegui ler o cartão.</strong><br>
          Motivo: ${r.motivo === 'guias-nao-encontrados'
            ? 'os 4 quadrados dos cantos não apareceram inteiros na imagem. Aproxime, alinhe e tente de novo com boa luz.'
            : (r.flags.join('; ') || 'código ilegível')}. Tente novamente.</div>`;
        return;
      }
      if (r.provaCode !== prova.code) {
        resultado.innerHTML = `<div class="errobox">Este cartão é da <strong>prova código ${String(r.provaCode).padStart(2, '0')}</strong>, mas a prova aberta é a código ${String(prova.code).padStart(2, '0')}. Confira a pilha!</div>`;
        return;
      }
      const aluno = alunos.find((a) => a.codigo === r.alunoCode);
      if (!aluno) {
        resultado.innerHTML = `<div class="errobox">Código de aluno <strong>#${String(r.alunoCode).padStart(3, '0')}</strong> não pertence a esta turma.</div>`;
        return;
      }
      const g = Grading.nota(prova, r.respostas);
      const linhas = r.respostas.map((resp, i) => {
        const certa = prova.cardItens[i].correta;
        const ok = resp === certa;
        return `<tr>
          <td>${i + 1}</td>
          <td>${resp || '<em>em branco</em>'}</td>
          <td>${certa}</td>
          <td>${resp ? (ok ? '✅' : '❌') : '➖'}</td>
        </tr>`;
      }).join('');
      resultado.innerHTML = `
        <div class="cartao resultado-correcao" style="border:2.5px solid var(--verde)">
          <h2 style="margin-top:0">${App.esc(aluno.nome)} <span class="etiqueta">#${String(aluno.codigo).padStart(3, '0')}</span></h2>
          <p style="font-size:1.35rem;margin:4px 0"><strong>Nota: ${g.nota.toFixed(1)}</strong> <span class="suave">(${g.acertos}/${g.total} acertos)</span></p>
          ${r.flags.length ? `<div class="aviso">⚠️ ${r.flags.map(App.esc).join('<br>⚠️ ')}</div>` : ''}
          <details><summary>Ver leitura questão a questão</summary>
            <div class="tabela-env"><table><tr><th>Q</th><th>Marcada</th><th>Gabarito</th><th></th></tr>${linhas}</table></div>
          </details>
          <div class="botao-linha">
            <button class="verde" id="salvar-corr">Salvar e próximo cartão</button>
            <button class="secundario" id="descartar">Descartar leitura</button>
          </div>
        </div>`;
      document.getElementById('salvar-corr').onclick = async () => {
        const antigas = (await DB.all('correcoes')).filter((c) => c.provaId === provaId && c.alunoId === aluno.id);
        for (const c of antigas) await DB.del('correcoes', c.id);
        await DB.put('correcoes', {
          id: uid(), provaId, alunoId: aluno.id, codigoAluno: aluno.codigo,
          respostas: r.respostas, nota: g.nota, acertos: g.acertos, total: g.total,
          flags: r.flags, criadaEm: new Date().toISOString(),
        });
        App.toast(`Nota de ${aluno.nome.split(' ')[0]} salva ✓`);
        recentes.unshift({ nome: aluno.nome, nota: g.nota });
        if (recentes.length > 8) recentes.pop();
        resultado.innerHTML = '';
        progresso();
        desenharRecentes();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      document.getElementById('descartar').onclick = () => { resultado.innerHTML = ''; };
    }

    parar = () => {
      if (loopId) clearTimeout(loopId);
      if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    };
    // desligar a câmera ao trocar de tela
    const obs = new MutationObserver(() => {
      if (!document.getElementById('cam')) { parar(); obs.disconnect(); }
    });
    obs.observe(document.getElementById('view'), { childList: true });
  }

  return { render, renderCamera };
})();
