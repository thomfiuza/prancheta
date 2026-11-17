/* Prancheta — visão computacional do cartão-resposta.
   Sem dependências: binarização (Otsu) + componentes conectados para achar os
   4 quadrados-guia, homografia (DLT 4 pontos) e amostragem das bolhas. */
'use strict';
const Vision = (() => {

  function cinza(img) {
    const d = img.data, n = img.width * img.height, g = new Uint8Array(n);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    }
    return g;
  }

  function otsu(g) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) hist[g[i]]++;
    const total = g.length;
    let soma = 0;
    for (let t = 0; t < 256; t++) soma += t * hist[t];
    let somaB = 0, wB = 0, melhor = -1, limiar = 127;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      somaB += t * hist[t];
      const mB = somaB / wB, mF = (soma - somaB) / wF;
      const entre = wB * wF * (mB - mF) * (mB - mF);
      if (entre > melhor) { melhor = entre; limiar = t; }
    }
    return limiar;
  }

  function componentes(bin, w, h) {
    const rotulo = new Int32Array(w * h).fill(-1);
    const comps = [];
    const pilha = new Int32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (bin[idx] !== 1 || rotulo[idx] !== -1) continue;
        // flood fill
        let topo = 0; pilha[topo++] = idx; rotulo[idx] = comps.length;
        let area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0;
        while (topo > 0) {
          const p = pilha[--topo];
          const px = p % w, py = (p / w) | 0;
          area++; sx += px; sy += py;
          if (px < x0) x0 = px; if (px > x1) x1 = px;
          if (py < y0) y0 = py; if (py > y1) y1 = py;
          // 4-vizinhos
          if (px > 0 && bin[p - 1] === 1 && rotulo[p - 1] === -1) { rotulo[p - 1] = comps.length; pilha[topo++] = p - 1; }
          if (px < w - 1 && bin[p + 1] === 1 && rotulo[p + 1] === -1) { rotulo[p + 1] = comps.length; pilha[topo++] = p + 1; }
          if (py > 0 && bin[p - w] === 1 && rotulo[p - w] === -1) { rotulo[p - w] = comps.length; pilha[topo++] = p - w; }
          if (py < h - 1 && bin[p + w] === 1 && rotulo[p + w] === -1) { rotulo[p + w] = comps.length; pilha[topo++] = p + w; }
        }
        comps.push({ x0, y0, x1, y1, area, cx: sx / area, cy: sy / area });
      }
    }
    return comps;
  }

  /* Localiza os 4 quadrados-guia. Devolve {t, pontos:[TE,TD,BD,BE]} ou null. */
  function detectar(gray, w, h) {
    const t = otsu(gray);
    const bin = new Uint8Array(w * h);
    for (let i = 0; i < bin.length; i++) bin[i] = gray[i] < t ? 1 : 0;
    const comps = componentes(bin, w, h);
    const lim = Math.min(w, h);
    const cand = comps.filter((c) => {
      const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
      const preenche = c.area / (bw * bh);
      const aspecto = bw / bh;
      return preenche > 0.55 && aspecto > 0.6 && aspecto < 1.6 &&
        bw > lim * 0.015 && bw < lim * 0.18;
    });
    const cantos = [[0, 0], [w, 0], [w, h], [0, h]];
    const usados = new Set();
    const pontos = [];
    for (const [cx, cy] of cantos) {
      let melhor = null, melhorD = Infinity;
      for (let i = 0; i < cand.length; i++) {
        if (usados.has(i)) continue;
        const c = cand[i];
        const d = Math.hypot(c.cx - cx, c.cy - cy);
        if (d < lim * 0.45 && d < melhorD) { melhor = i; melhorD = d; }
      }
      if (melhor === null) return null;
      usados.add(melhor);
      pontos.push([cand[melhor].cx, cand[melhor].cy]);
    }
    // sanidade: área do quadrilátero
    const areaQuad = Math.abs(
      (pontos[0][0] * pontos[1][1] - pontos[1][0] * pontos[0][1]) +
      (pontos[1][0] * pontos[2][1] - pontos[2][0] * pontos[1][1]) +
      (pontos[2][0] * pontos[3][1] - pontos[3][0] * pontos[2][1]) +
      (pontos[3][0] * pontos[0][1] - pontos[0][0] * pontos[3][1])
    ) / 2;
    if (areaQuad < w * h * 0.05) return null;
    return { t, pontos };
  }

  function resolver(A, b) { // eliminação gaussiana 8×8
    const n = b.length;
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = b[r];
      for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
      x[r] = s / A[r][r];
    }
    return x;
  }

  function homografia(origem, destino) { // 4 pontos [x,y] → 4 pontos [x,y]
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = origem[i];
      const [u, v] = destino[i];
      A.push([x, y, 1, 0, 0, 0, -x * u, -y * u]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -x * v, -y * v]); b.push(v);
    }
    const h = resolver(A, b);
    h.push(1); // H33 é sempre 1 por convenção
    return h;
  }

  function aplicar(H, x, y) {
    const d = H[6] * x + H[7] * y + H[8];
    return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
  }

  function amostra(gray, w, t, pt, raio) {
    const [cx, cy] = pt;
    let escuro = 0, tot = 0;
    for (let dy = -raio; dy <= raio; dy++) {
      for (let dx = -raio; dx <= raio; dx++) {
        const x = Math.round(cx + dx), y = Math.round(cy + dy);
        if (x < 0 || y < 0 || x >= w || y >= (gray.length / w)) continue;
        tot++;
        if (gray[y * w + x] < t) escuro++;
      }
    }
    return tot ? escuro / tot : 0;
  }

  const LIMIAR_MARCA = 0.42;

  /* Leitura completa: recebe um <canvas> com a foto do cartão. */
  function lerCartao(canvas, nQuestoes) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const gray = cinza(img);
    const det = detectar(gray, img.width, img.height);
    if (!det) return { ok: false, motivo: 'guias-nao-encontrados' };
    const H = homografia(Card.CANTOS, det.pontos); // canônico → imagem
    const lay = Card.visionLayout(nQuestoes);
    // janela pequena: só o interior da bolha (raio ≈ 40% do raio da bolha na imagem),
    // para não confundir o anel vazio com marcação
    const raio = Math.max(3, Math.round(img.width / 200));
    const mapa = ([x, y]) => aplicar(H, x, y);

    function lerDigitos(cols, rotulo, flags) {
      let valor = '';
      for (const col of cols) {
        const fills = col.map((pt) => amostra(gray, img.width, det.t, mapa(pt), raio));
        let melhor = 0;
        for (let d = 1; d < 10; d++) if (fills[d] > fills[melhor]) melhor = d;
        if (fills[melhor] < 0.5) { flags.push(rotulo + ': dígito ilegível'); return null; }
        const marcadas = fills.filter((f) => f > 0.5).length;
        if (marcadas > 1) flags.push(rotulo + ': código com marca dupla (conferir)');
        valor = (valor === '' ? 0 : valor * 10) + melhor;
      }
      return valor;
    }

    const flags = [];
    const provaCode = lerDigitos(lay.provaCols, 'PROVA', flags);
    const alunoCode = lerDigitos(lay.alunoCols, 'ALUNO', flags);
    const respostas = [];
    for (let i = 0; i < nQuestoes; i++) {
      const fills = lay.respostas[i].bolhas.map((pt) => amostra(gray, img.width, det.t, mapa(pt), raio));
      const marc = fills.map((f, k) => (f > LIMIAR_MARCA ? k : -1)).filter((k) => k >= 0);
      if (marc.length === 0) respostas.push(null);
      else if (marc.length === 1) respostas.push('ABCDE'[marc[0]]);
      else {
        let melhor = marc[0];
        marc.forEach((k) => { if (fills[k] > fills[melhor]) melhor = k; });
        respostas.push('ABCDE'[melhor]);
        flags.push(`Questão ${i + 1}: mais de uma marca (considerada a mais forte — ${'ABCDE'[melhor]})`);
      }
    }
    return {
      ok: provaCode !== null && alunoCode !== null,
      provaCode, alunoCode, respostas, flags,
      pontos: det.pontos,
    };
  }

  return { cinza, otsu, detectar, homografia, aplicar, lerCartao, LIMIAR_MARCA };
})();
