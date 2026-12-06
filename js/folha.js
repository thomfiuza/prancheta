/* Prancheta — a Tesoura: separa uma foto de folha/prancha em questões
   e remove o carimbo com dados do aluno (privacidade por desenho).
   Sempre assistido: o app propõe os cortes, a professora confirma. */
'use strict';
const Folha = (() => {
  const W = 800; // largura de trabalho da análise

  function carregar(arq) {
    return new Promise((res, rej) => {
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('não consegui abrir esta imagem'));
        img.src = rd.result;
      };
      rd.onerror = rej;
      rd.readAsDataURL(arq);
    });
  }

  /* imagem → pixels cinzas, corrigindo a inclinação informada */
  function rasterizar(img, angulo) {
    const esc = W / (img.naturalWidth || img.width);
    const Wd = W, Hd = Math.round((img.naturalHeight || img.height) * esc);
    const cv = document.createElement('canvas');
    cv.width = Wd; cv.height = Hd;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#fff'; c.fillRect(0, 0, Wd, Hd);
    c.translate(Wd / 2, Hd / 2);
    c.rotate(angulo * Math.PI / 180);
    c.translate(-Wd / 2, -Hd / 2);
    c.drawImage(img, 0, 0, Wd, Hd);
    const d = c.getImageData(0, 0, Wd, Hd).data;
    const gray = new Float32Array(Wd * Hd);
    for (let i = 0; i < Wd * Hd; i++) {
      gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    }
    return { gray, W: Wd, H: Hd };
  }

  /* força de "borda horizontal" por linha (gradiente vertical) — linhas de
     verdade são finas e fortes; mesa/sombra são suaves */
  function perfilBordas(gray, Wd, H) {
    const s = new Float32Array(H);
    const x0 = Math.floor(Wd * 0.10), x1 = Math.ceil(Wd * 0.90);
    for (let y = 0; y < H - 1; y++) {
      let soma = 0;
      for (let x = x0; x < x1; x++) soma += Math.abs(gray[(y + 1) * Wd + x] - gray[y * Wd + x]);
      s[y] = soma / (x1 - x0);
    }
    const out = new Float32Array(H);
    for (let y = 0; y < H; y++) {
      const a = y > 0 ? s[y - 1] : 0, b = s[y], cc = y < H - 2 ? s[y + 1] : 0;
      out[y] = (a + b + cc) / 3;
    }
    return out;
  }

  /* densidade de traços verticais numa faixa (o carimbo é uma grade de
     campos → densidade bem maior que a das áreas de desenho) */
  function densidadeVertical(gray, Wd, H, de, ate) {
    const y0 = Math.min(H - 2, Math.floor(de * H) + 3), y1 = Math.max(y0 + 1, Math.ceil(ate * H) - 3);
    const x0 = Math.floor(Wd * 0.08), x1 = Math.ceil(Wd * 0.92);
    let soma = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1 - 1; x++) soma += Math.abs(gray[y * Wd + x + 1] - gray[y * Wd + x]);
    }
    return soma / ((y1 - y0) * (x1 - x0));
  }

  function picos(s, H, sens) {
    const ord = Array.from(s).sort((a, b) => a - b);
    const med = ord[Math.floor(ord.length / 2)];
    let soma = 0;
    for (let y = 0; y < H; y++) soma += s[y];
    const media = soma / H;
    const lim = Math.max(media * 4, med * 6) / (sens || 1);
    const linhas = [];
    let y = 2;
    while (y < H - 3) {
      let ehPico = s[y] > lim;
      if (ehPico) {
        for (let k = Math.max(0, y - 4); k <= Math.min(H - 1, y + 4); k++) {
          if (s[k] > s[y]) { ehPico = false; break; }
        }
      }
      if (ehPico) { linhas.push(y / H); y += 6; } else y++;
    }
    return linhas;
  }

  /* encontra a inclinação da folha (busca grossa + fina) */
  function analisar(img) {
    let melhor = null;
    const tentar = (ang) => {
      const r = rasterizar(img, ang);
      const s = perfilBordas(r.gray, r.W, r.H);
      let pico = 0;
      for (let y = 0; y < r.H; y++) if (s[y] > pico) pico = s[y];
      if (!melhor || pico > melhor.pico) melhor = { angulo: ang, pico, gray: r.gray, W: r.W, H: r.H, s };
    };
    for (let a = -6; a <= 6; a += 1) tentar(a);
    const base = melhor.angulo;
    for (let a = base - 1; a <= base + 1.01; a += 0.25) tentar(a);
    return melhor;
  }

  /* propõe cortes (divisórias), carimbo e faixas de questão.
     sens > 1 = mais cortes · sens < 1 = menos cortes */
  function propor(an, sens) {
    const { gray, W: Wd, H, s } = an;
    const linhas = picos(s, H, sens);
    if (linhas.length < 2) {
      return { cortes: [], carimbo: null, faixas: [{ de: 0.01, ate: 0.99 }] };
    }
    // moldura do topo: consome o agrupamento inicial de linhas próximas
    let i = 0;
    while (i + 1 < linhas.length && linhas[i + 1] - linhas[i] < 0.03) i++;
    const inicio = linhas[i];
    // borda de baixo: última linha forte (se estiver longe do fim, usa o fim da imagem)
    const fimFolha = (1 - linhas[linhas.length - 1] > 0.06) ? 0.985 : linhas[linhas.length - 1];

    // carimbo — dois indícios, qualquer um basta:
    //  A) "grade": 3+ linhas com espaçamento ≤5% subindo do fim da folha
    //  B) "campos densos": faixa no terço final com muitos traços verticais
    let carimbo = null;
    const bandas = [];
    for (let k = i; k < linhas.length - 1; k++) bandas.push({ de: linhas[k], ate: linhas[k + 1] });
    const altas = bandas.filter((b) => b.ate - b.de > 0.10);
    const dvsAltas = altas.map((b) => densidadeVertical(gray, Wd, H, b.de, b.ate)).sort((a, b) => a - b);
    const medAltas = dvsAltas.length ? dvsAltas[Math.floor(dvsAltas.length / 2)] : 0;

    let topoGrade = null;
    let kg = linhas.length - 1;
    while (kg - 1 > i && linhas[kg] - linhas[kg - 1] <= 0.05) kg--;
    if (linhas.length - 1 - kg >= 2 && linhas[kg] > 0.62) topoGrade = linhas[kg];

    let topoCampos = null;
    for (const b of bandas) {
      const h = b.ate - b.de;
      if (b.de > 0.62 && h <= 0.16 && densidadeVertical(gray, Wd, H, b.de, b.ate) >= Math.max(2 * medAltas, 2.2)) {
        topoCampos = b.de;
        break;
      }
    }
    const deCarimbo = [topoGrade, topoCampos].filter((v) => v !== null).sort((a, b) => a - b)[0];
    if (deCarimbo != null) carimbo = { de: deCarimbo, ate: fimFolha };

    // cortes interiores: linhas entre o início e o carimbo (ou o fim), agrupando as coladas
    const limite = carimbo ? carimbo.de : fimFolha;
    const cortes = [];
    for (const l of linhas) {
      if (l <= inicio + 0.02 || l >= limite - 0.02) continue;
      if (cortes.length && l - cortes[cortes.length - 1] < 0.025) continue;
      cortes.push(l);
    }

    // faixas de questão
    const limites = [inicio, ...cortes, limite];
    const faixas = [];
    for (let k = 0; k < limites.length - 1; k++) {
      if (limites[k + 1] - limites[k] >= 0.035) faixas.push({ de: limites[k], ate: limites[k + 1] });
    }
    if (!faixas.length) faixas.push({ de: inicio, ate: limite });
    return { cortes, carimbo, faixas };
  }

  /* faixas de questão a partir dos cortes escolhidos (pela professora ou pela proposta) */
  function faixasDe(cortes, carimbo, inicioPadrao, fimPadrao) {
    const inicio = inicioPadrao != null ? inicioPadrao : 0.01;
    const limite = carimbo ? carimbo.de : (fimPadrao != null ? fimPadrao : 0.99);
    const limites = [inicio, ...cortes.slice().sort((a, b) => a - b).filter((c) => c > inicio + 0.02 && c < limite - 0.02), limite];
    const faixas = [];
    for (let k = 0; k < limites.length - 1; k++) {
      if (limites[k + 1] - limites[k] >= 0.035) faixas.push({ de: limites[k], ate: limites[k + 1] });
    }
    return faixas.length ? faixas : [{ de: inicio, ate: limite }];
  }

  /* recorta as faixas na resolução boa (já endireitada) → dataURLs JPEG */
  function recortar(img, angulo, faixas) {
    const natW = img.naturalWidth || img.width, natH = img.naturalHeight || img.height;
    const esc = Math.min(1, 1600 / natW);
    const Wf = Math.round(natW * esc), Hf = Math.round(natH * esc);
    const cv = document.createElement('canvas');
    cv.width = Wf; cv.height = Hf;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, Wf, Hf);
    c.translate(Wf / 2, Hf / 2);
    c.rotate(angulo * Math.PI / 180);
    c.translate(-Wf / 2, -Hf / 2);
    c.drawImage(img, 0, 0, Wf, Hf);
    return faixas.map((f) => {
      const y0 = Math.max(0, Math.floor((f.de + 0.004) * Hf));
      const y1 = Math.min(Hf, Math.ceil((f.ate - 0.004) * Hf));
      const larg = Wf, alt = Math.max(10, y1 - y0);
      const esc2 = Math.min(1, 1400 / larg);
      const fc = document.createElement('canvas');
      fc.width = Math.round(larg * esc2); fc.height = Math.round(alt * esc2);
      fc.getContext('2d').drawImage(cv, 0, y0, larg, alt, 0, 0, fc.width, fc.height);
      return fc.toDataURL('image/jpeg', 0.82);
    });
  }

  return { carregar, analisar, propor, faixasDe, recortar };
})();
