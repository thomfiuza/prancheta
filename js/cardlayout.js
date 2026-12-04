/* Prancheta — layout do cartão-resposta.
   FONTE ÚNICA DA VERDADE: o mesmo desenho geométrico gera o SVG de impressão
   e orienta a leitura pela câmera. Coordenadas canônicas: 1000 × 1414 (A4). */
'use strict';
const Card = (() => {
  const W = 1000, H = 1414, R = 13;
  // Quadrados-guia (fiduciais) nos 4 cantos — centros canônicos:
  const CANTOS = [[66, 66], [934, 66], [934, 1348], [66, 1348]]; // TE, TD, BD, BE
  const FID = 60; // lado do quadrado
  // Grades de código: colunas de dígitos (0–9 por linha)
  const PROVA_COLS = [120, 175];          // dezena, unidade (código da prova 00–99)
  const ALUNO_COLS = [280, 335, 390];     // centena, dezena, unidade (código 000–999)
  const CODE_Y0 = 360, CODE_PITCH = 38;
  // Respostas (bolhas A–E)
  const ANS_X_BASE = [545, 790];          // início das bolhas em cada sub-coluna
  const ANS_NUM_X = [500, 745];           // número da questão
  const ANS_PITCH_X = 38, ANS_Y0 = 350, ANS_PITCH_Y = 44;

  function porColuna(n) { return n <= 15 ? n : Math.ceil(n / 2); }
  function ansPitchY(n) {
    const p = porColuna(n);
    return p <= 1 ? ANS_PITCH_Y : Math.min(ANS_PITCH_Y, 700 / (p - 1));
  }
  function capacidadeMax() { return 40; }

  function codigoPos(tipo, colIdx, digito) {
    const cols = tipo === 'prova' ? PROVA_COLS : ALUNO_COLS;
    return [cols[colIdx], CODE_Y0 + digito * CODE_PITCH];
  }

  function respostaPos(i, total) {
    const pc = porColuna(total);
    const col = Math.floor(i / pc);
    const linha = i % pc;
    const y = ANS_Y0 + linha * ansPitchY(total);
    const xBase = ANS_X_BASE[col];
    return {
      num: [ANS_NUM_X[col], y],
      bolhas: [0, 1, 2, 3, 4].map((k) => [xBase + k * ANS_PITCH_X, y]),
    };
  }

  function visionLayout(n) {
    return {
      provaCols: PROVA_COLS.map((x, c) => Array.from({ length: 10 }, (_, d) => codigoPos('prova', c, d))),
      alunoCols: ALUNO_COLS.map((x, c) => Array.from({ length: 10 }, (_, d) => codigoPos('aluno', c, d))),
      respostas: Array.from({ length: n }, (_, i) => respostaPos(i, n)),
    };
  }

  function digitos(codigo, casas) {
    return String(codigo).padStart(casas, '0').split('').map(Number);
  }

  function bolha(x, y, preenchida) {
    return preenchida
      ? `<circle cx="${x}" cy="${y}" r="${R}" fill="#000"/>`
      : `<circle cx="${x}" cy="${y}" r="${R}" fill="#fff" stroke="#000" stroke-width="3"/>`;
  }

  /* Gera o cartão-resposta completo como SVG (vetorial → impressão nítida). */
  function svgCartao(o) {
    // o: {titulo, escola, professor, turmaNome, dataProva, provaCode, alunoNome, alunoCode, nQuestoes}
    const n = o.nQuestoes;
    const s = [];
    s.push(`<svg class="aluno-card" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:190mm;height:auto">`);
    s.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`);
    // fiduciais
    [[36, 36], [W - 36 - FID, 36], [36, H - 36 - FID], [W - 36 - FID, H - 36 - FID]]
      .forEach(([x, y]) => s.push(`<rect x="${x}" y="${y}" width="${FID}" height="${FID}" fill="#000"/>`));
    // cabeçalho
    s.push(`<text x="${W / 2}" y="132" font-size="42" font-weight="bold" text-anchor="middle" font-family="sans-serif" fill="#000">${escXml(o.titulo)}</text>`);
    s.push(`<text x="${W / 2}" y="170" font-size="22" text-anchor="middle" font-family="sans-serif" fill="#333">${escXml(o.escola)}${o.professor ? ' · Profª. ' + escXml(o.professor) : ''}</text>`);
    s.push(`<text x="${W / 2}" y="212" font-size="24" text-anchor="middle" font-family="sans-serif" fill="#000">Turma: ${escXml(o.turmaNome)}   ·   Data: ${escXml(o.dataProva || '____/____/______')}</text>`);
    s.push(`<text x="90" y="262" font-size="28" font-weight="bold" font-family="sans-serif" fill="#000">Nome: ${escXml(o.alunoNome)}</text>`);
    s.push(`<line x1="90" y1="276" x2="940" y2="276" stroke="#000" stroke-width="1.5"/>`);
    // códigos
    s.push(`<text x="235" y="306" font-size="17" text-anchor="middle" font-family="sans-serif" fill="#444">CÓDIGOS (já vêm preenchidos)</text>`);
    s.push(`<text x="147" y="330" font-size="19" font-weight="bold" text-anchor="middle" font-family="sans-serif" fill="#000">PROVA</text>`);
    s.push(`<text x="335" y="330" font-size="19" font-weight="bold" text-anchor="middle" font-family="sans-serif" fill="#000">ALUNO</text>`);
    const rotulosProva = ['D', 'U'], rotulosAluno = ['C', 'D', 'U'];
    rotulosProva.forEach((r, c) => s.push(`<text x="${PROVA_COLS[c]}" y="${CODE_Y0 - 20}" font-size="15" text-anchor="middle" font-family="sans-serif" fill="#555">${rotulosProva[c]}</text>`));
    rotulosAluno.forEach((c2, c) => s.push(`<text x="${ALUNO_COLS[c]}" y="${CODE_Y0 - 20}" font-size="15" text-anchor="middle" font-family="sans-serif" fill="#555">${rotulosAluno[c]}</text>`));
    const dp = digitos(o.provaCode, 2), da = digitos(o.alunoCode, 3);
    for (let d = 0; d <= 9; d++) {
      const y = CODE_Y0 + d * CODE_PITCH;
      s.push(`<text x="80" y="${y + 5}" font-size="16" text-anchor="middle" font-family="sans-serif" fill="#555">${d}</text>`);
      for (let c = 0; c < 2; c++) s.push(bolha(PROVA_COLS[c], y, dp[c] === d));
      for (let c = 0; c < 3; c++) s.push(bolha(ALUNO_COLS[c], y, da[c] === d));
      s.push(`<text x="420" y="${y + 5}" font-size="16" text-anchor="middle" font-family="sans-serif" fill="#555">${d}</text>`);
    }
    s.push(`<line x1="455" y1="320" x2="455" y2="${CODE_Y0 + 9 * CODE_PITCH + 20}" stroke="#bbb" stroke-width="1.5"/>`);
    // respostas
    s.push(`<text x="${(ANS_NUM_X[0] + 700) / 2}" y="306" font-size="21" font-weight="bold" text-anchor="middle" font-family="sans-serif" fill="#000">RESPOSTAS</text>`);
    const letras = ['A', 'B', 'C', 'D', 'E'];
    const pc = porColuna(n);
    for (let col = 0; col < (n > 15 ? 2 : 1); col++) {
      for (let k = 0; k < 5; k++) {
        s.push(`<text x="${ANS_X_BASE[col] + k * ANS_PITCH_X}" y="${ANS_Y0 - 20}" font-size="16" font-weight="bold" text-anchor="middle" font-family="sans-serif" fill="#333">${letras[k]}</text>`);
      }
    }
    for (let i = 0; i < n; i++) {
      const pos = respostaPos(i, n);
      s.push(`<text x="${pos.num[0]}" y="${pos.num[1] + 6}" font-size="20" text-anchor="middle" font-family="sans-serif" fill="#000">${i + 1}.</text>`);
      pos.bolhas.forEach(([x, y]) => s.push(bolha(x, y, false)));
    }
    // rodapé
    s.push(`<text x="90" y="1160" font-size="19" font-family="sans-serif" fill="#333">• Preencha a bolinha por inteiro, com caneta preta ou azul.</text>`);
    s.push(`<text x="90" y="1195" font-size="19" font-family="sans-serif" fill="#333">• Marque apenas UMA resposta por questão.</text>`);
    s.push(`<text x="90" y="1230" font-size="19" font-family="sans-serif" fill="#333">• Não dobre, não amasse e não rabisque os quadrados dos cantos.</text>`);
    s.push(`<text x="${W / 2}" y="1285" font-size="13" text-anchor="middle" font-family="sans-serif" fill="#999">Prancheta · cartão-resposta · ${escXml(o.titulo)}</text>`);
    s.push('</svg>');
    return s.join('');
  }

  function escXml(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  return {
    W, H, R, CANTOS,
    capacidadeMax, porColuna, codigoPos, respostaPos, visionLayout, svgCartao, escXml,
  };
})();
