/* Prancheta — Diário: notas por turma, médias, exportação CSV,
   sincronização entre aparelhos (por mudanças) e backup completo */
'use strict';
const Diario = (() => {
  const LOJAS_SYNC = ['turmas', 'alunos', 'questoes', 'provas', 'correcoes'];
  const quando = (r) => (r && (r.atualizadoEm || r.criadaEm)) || '';

  /* ---------- CSV ---------- */
  async function csv(turmaId) {
    const [correcoes, provas, alunos, turmas] = await Promise.all([
      DB.all('correcoes'), DB.all('provas'), DB.all('alunos'), DB.all('turmas'),
    ]);
    const linhas = [['Turma', 'Aluno', 'Codigo', 'Prova', 'Data', 'Nota', 'Acertos', 'Questoes', 'Observacoes'].join(';')];
    correcoes
      .filter((c) => {
        const a = alunos.find((x) => x.id === c.alunoId);
        return a && a.turmaId === turmaId;
      })
      .forEach((c) => {
        const a = alunos.find((x) => x.id === c.alunoId);
        const p = provas.find((x) => x.id === c.provaId);
        const t = turmas.find((x) => x.id === turmaId);
        linhas.push([
          t ? t.nome : '', a.nome, String(a.codigo).padStart(3, '0'),
          p ? p.titulo : '', p ? p.data : '',
          String(c.nota).replace('.', ','), c.acertos, c.total,
          (c.flags || []).join(' | '),
        ].map((s) => `"${String(s).replace(/"/g, '""')}"`).join(';'));
      });
    return '﻿' + linhas.join('\r\n');
  }

  function baixar(nomeArq, conteudo, tipo) {
    const blob = new Blob([conteudo], { type: tipo || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArq;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* No celular, oferece o menu de compartilhamento (WhatsApp, e-mail, Drive...) */
  async function compartilharOuBaixar(nomeArq, conteudo) {
    const arq = new File([conteudo], nomeArq, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [arq] })) {
      try { await navigator.share({ files: [arq], title: 'Prancheta — sincronização' }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    baixar(nomeArq, conteudo, 'application/json');
  }

  /* ---------- SINCRONIZAÇÃO POR MUDANÇAS ----------
     Exporta só o que mudou desde o último envio; na importação, os dados se
     MESCLAM (quem foi alterado por último vence) — nada é substituído à força. */
  async function syncExport(tudo) {
    const cfg = await App.getCfg();
    const desde = tudo ? null : (cfg.ultimoSync || null);
    const dados = {};
    for (const l of LOJAS_SYNC) {
      const todos = await DB.all(l);
      dados[l] = desde ? todos.filter((r) => quando(r) > desde) : todos;
    }
    dados.config = [cfg]; // contadores de código viajam junto
    const lix = (await DB.get('config', 'lixeira')) || { itens: [] };
    dados._lixeira = desde ? lix.itens.filter((i) => i.em > desde) : lix.itens;
    cfg.ultimoSync = new Date().toISOString();
    await App.saveCfg(cfg);
    return JSON.stringify({ tipo: 'sync', versao: 1, geradoEm: cfg.ultimoSync, dados }, null, 2);
  }

  async function syncImport(texto) {
    const obj = JSON.parse(texto);
    if (!obj || obj.tipo !== 'sync' || !obj.dados) {
      throw new Error('este arquivo não é uma sincronização do Prancheta');
    }
    const res = { novos: 0, atualizados: 0, iguais: 0, removidos: 0 };
    for (const l of LOJAS_SYNC) {
      for (const rec of (obj.dados[l] || [])) {
        const local = await DB.get(l, rec.id);
        if (!local) { await DB.putRaw(l, rec); res.novos++; }
        else if (quando(rec) > quando(local)) { await DB.putRaw(l, rec); res.atualizados++; }
        else { res.iguais++; }
      }
    }
    // exclusões vindas do outro aparelho
    const lixLocal = (await DB.get('config', 'lixeira')) || { id: 'lixeira', itens: [] };
    let lixMudou = false;
    for (const t of (obj.dados._lixeira || [])) {
      const local = await DB.get(t.loja, t.id);
      if (local && quando(local) <= t.em) { await DB.delRaw(t.loja, t.id); res.removidos++; }
      const jaTem = lixLocal.itens.find((i) => i.loja === t.loja && i.id === t.id);
      if (!jaTem) { lixLocal.itens.push(t); lixMudou = true; }
      else if (jaTem.em < t.em) { jaTem.em = t.em; lixMudou = true; }
    }
    if (lixMudou) await DB.putRaw('config', lixLocal);
    // contadores de código: fica o maior dos dois lados (evita códigos repetidos)
    const cfgRemoto = (obj.dados.config || []).find((c) => c.id === 'cfg');
    if (cfgRemoto) {
      const cfgLocal = await App.getCfg();
      cfgLocal.nextAlunoCode = Math.max(cfgLocal.nextAlunoCode, cfgRemoto.nextAlunoCode || 1);
      cfgLocal.nextProvaCode = Math.max(cfgLocal.nextProvaCode, cfgRemoto.nextProvaCode || 1);
      await App.saveCfg(cfgLocal);
    }
    return res;
  }

  /* ---------- interface ---------- */
  function fmtNota(n) { return String(Math.round(n * 10) / 10).replace('.', ','); }

  async function render(v) {
    const [turmas, alunos, provas, correcoes] = await Promise.all([
      DB.all('turmas'), DB.all('alunos'), DB.all('provas'), DB.all('correcoes'),
    ]);
    v.innerHTML = `
      <h1>Diário</h1>
      ${turmas.length === 0 ? '<div class="aviso">Nenhuma turma por aqui ainda — crie uma em <a href="#/turmas">Turmas</a>, ou <strong>traga os dados de outro aparelho</strong> com a sincronização aqui embaixo 👇</div>' : `
      <label>Turma</label>
      <select id="sel-turma">${turmas.map((t) => `<option value="${t.id}">${App.esc(t.nome)}</option>`).join('')}</select>
      <div id="matriz"></div>`}

      ${typeof Nuvem !== 'undefined' && Nuvem.configurada() ? `
      <div class="cartao">
        <h2 style="margin-top:0">☁️ Sincronização automática</h2>
        <div id="nuvem-estado"><p class="mini">verificando…</p></div>
      </div>` : ''}

      <div class="cartao">
        <h2 style="margin-top:0">🔄 Sincronizar por arquivo</h2>
        <p class="mini" style="margin-top:0">Leva só as <strong>mudanças</strong> de um aparelho para o outro e <strong>junta</strong> com o que já existe — nada é substituído à força. Funciona <strong>sem internet</strong> (o arquivo vai por WhatsApp/e-mail).</p>
        <div class="hint" style="margin:8px 0">📱 Fotografou folhas no celular? Exporte as mudanças → importe no 💻 computador e organize com teclado e mouse. Montou a prova no PC? Mesmo caminho de volta.</div>
        <div class="botao-linha">
          <button id="sync-exp">📤 Exportar mudanças</button>
          <label class="botao secundario" style="cursor:pointer">📥 Importar mudanças
            <input type="file" id="sync-imp" accept="application/json,.json" style="display:none">
          </label>
        </div>
        <p class="mini">Primeira vez num aparelho novo? Use <a href="#" id="sync-exp-tudo"><strong>exportar TUDO</strong></a> (uma vez só).</p>
        <div id="sync-resultado"></div>
      </div>

      <div class="cartao">
        <h2 style="margin-top:0">Exportar e backup</h2>
        <div class="botao-linha">
          <button class="secundario" id="exp-csv">⬇️ Notas em planilha (CSV)</button>
          <button class="secundario" id="exp-json">💾 Backup completo</button>
        </div>
        <div class="botao-linha">
          <label class="botao secundario" style="cursor:pointer">📥 Restaurar backup
            <input type="file" id="imp-json" accept="application/json,.json" style="display:none">
          </label>
        </div>
        <p class="mini">O backup completo é sua segurança contra perda do aparelho: guarda TUDO num arquivo só. <strong>Atenção:</strong> restaurar um backup <strong>substitui</strong> todos os dados atuais — para o dia a dia entre celular e PC, prefira a sincronização acima, que mescla sem apagar.</p>
      </div>`;

    const sel = document.getElementById('sel-turma');
    if (sel) {
      sel.onchange = () => desenharMatriz(sel.value);
      desenharMatriz(sel.value);
    }

    async function desenharMatriz(turmaId) {
      const alunosT = alunos.filter((a) => a.turmaId === turmaId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const provasT = provas.filter((p) => p.turmaId === turmaId).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
      const box = document.getElementById('matriz');
      if (!provasT.length) {
        box.innerHTML = `<div class="vazio">Nenhuma prova aplicada nesta turma ainda.<br>Monte a primeira em <a href="#/provas"><strong>Provas</strong></a> 📝</div>`;
        return;
      }
      const notaDe = (alunoId, provaId) => {
        const c = correcoes.find((x) => x.provaId === provaId && x.alunoId === alunoId);
        return c ? c.nota : null;
      };
      const media = (nums) => {
        const vals = nums.filter((n) => n !== null && n !== undefined);
        return vals.length ? vals.reduce((s, n) => s + n, 0) / vals.length : null;
      };
      const mediaAluno = (a) => media(provasT.map((p) => notaDe(a.id, p.id)));
      const mediaProva = (p) => media(alunosT.map((a) => notaDe(a.id, p.id)));

      box.innerHTML = `<div class="tabela-env"><table>
        <tr><th>Aluno</th>${provasT.map((p) => `<th>${App.esc(p.titulo.slice(0, 18))}</th>`).join('')}<th>Média</th></tr>
        ${alunosT.map((a) => {
          const m = mediaAluno(a);
          return `<tr>
          <td>${App.esc(a.nome)}</td>
          ${provasT.map((p) => {
            const n = notaDe(a.id, p.id);
            return `<td style="text-align:center">${n !== null ? `<strong>${fmtNota(n)}</strong>` : '<span class="suave">—</span>'}</td>`;
          }).join('')}
          <td style="text-align:center;background:#f6f2e8">${m !== null ? `<strong>${fmtNota(m)}</strong>` : '—'}</td>
        </tr>`;
        }).join('')}
        <tr>
          <td><strong>Média da turma</strong></td>
          ${provasT.map((p) => {
            const m = mediaProva(p);
            return `<td style="text-align:center;background:#f6f2e8">${m !== null ? `<strong>${fmtNota(m)}</strong>` : '—'}</td>`;
          }).join('')}
          <td style="background:#f6f2e8"></td>
        </tr>
      </table></div>
      <p class="mini">${correcoes.filter((c) => provasT.some((p) => p.id === c.provaId)).length} correção(ões) registradas nesta turma · as médias consideram só os cartões já lidos.</p>`;
    }

    /* --- nuvem (sincronização automática) --- */
    async function desenharNuvem() {
      const box = document.getElementById('nuvem-estado');
      if (!box) return;
      const st = await Nuvem.estado();
      if (st.conectado) {
        box.innerHTML = `
          <div class="okbox" style="margin:0 0 10px">✓ Conectado ao espaço <strong>${App.esc(st.codigo)}</strong>. O que mudar aqui aparece nos outros aparelhos em segundos — e o que mudar lá aparece aqui, <strong>sem apertar nada</strong>.</div>
          <button class="secundario" id="nuvem-sair">Desconectar este aparelho</button>
          <p class="mini" style="margin-top:8px">Sem internet, tudo continua funcionando: o app guarda as mudanças e acerta com os outros aparelhos quando a conexão voltar.</p>`;
        document.getElementById('nuvem-sair').onclick = async () => {
          if (!confirm('Desconectar da nuvem? Os dados ficam neste aparelho, mas param de sincronizar sozinhos.')) return;
          await Nuvem.desconectar();
          App.toast('Nuvem desconectada');
          desenharNuvem();
        };
      } else {
        box.innerHTML = `
          <p class="mini" style="margin-top:0">Com a nuvem, celular e computador se atualizam <strong>sozinhos</strong>, sem exportar arquivo. Todos os aparelhos usam o mesmo <strong>código do espaço</strong>.</p>
          <label>Código do espaço</label>
          <input type="text" id="nuvem-codigo" placeholder="Ex.: PRANCHA-2026" style="text-transform:uppercase" autocomplete="off">
          <div class="botao-linha"><button id="nuvem-entrar">☁️ Conectar este aparelho</button></div>
          <p class="mini">Primeiro aparelho da família? Invente um código (mínimo 6 letras/números) e anote — os outros aparelhos digitam o mesmo. Quem souber o código enxerga os dados: não compartilhe fora de casa.</p>`;
        document.getElementById('nuvem-entrar').onclick = async () => {
          const codigo = document.getElementById('nuvem-codigo').value.trim();
          if (codigo.length < 6) return App.toast('Use um código de pelo menos 6 caracteres');
          App.toast('Conectando à nuvem…');
          try {
            await Nuvem.conectar(codigo);
            App.toast('☁️ Conectado ✓');
          } catch (err) {
            alert('Não consegui conectar: ' + ((err && err.message) || err));
          }
          desenharNuvem();
        };
      }
    }
    desenharNuvem();

    /* --- sincronização por arquivo --- */
    document.getElementById('sync-exp').onclick = async () => {
      const selo = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      await compartilharOuBaixar(`prancheta-mudancas-${selo}.json`, await syncExport(false));
      App.toast('Mudanças exportadas ✓ — envie o arquivo para o outro aparelho');
    };
    document.getElementById('sync-exp-tudo').onclick = async (e) => {
      e.preventDefault();
      const selo = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      await compartilharOuBaixar(`prancheta-tudo-${selo}.json`, await syncExport(true));
      App.toast('Exportação completa gerada ✓');
    };
    document.getElementById('sync-imp').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => {
        try {
          const r = await syncImport(rd.result);
          document.getElementById('sync-resultado').innerHTML =
            `<div class="okbox">✓ Sincronizado: <strong>${r.novos}</strong> novo(s), <strong>${r.atualizados}</strong> atualizado(s), <strong>${r.removidos}</strong> removido(s), ${r.iguais} já estavam iguais.</div>`;
          App.toast('Sincronização concluída ✓');
          render(v);
        } catch (err) {
          document.getElementById('sync-resultado').innerHTML =
            `<div class="errobox">Não consegui importar: ${App.esc(err.message)}</div>`;
        }
      };
      rd.readAsText(f);
    };

    /* --- exportações clássicas --- */
    document.getElementById('exp-csv').onclick = async () => {
      if (!sel) return App.toast('Crie uma turma primeiro');
      const t = turmas.find((x) => x.id === sel.value);
      baixar(`notas-${(t ? t.nome : 'turma').replace(/\W+/g, '-').toLowerCase()}.csv`, await csv(sel.value), 'text/csv;charset=utf-8');
      App.toast('Planilha exportada ✓');
    };

    document.getElementById('exp-json').onclick = async () => {
      const dados = {};
      for (const l of ['turmas', 'alunos', 'questoes', 'provas', 'correcoes', 'config']) dados[l] = await DB.all(l);
      const hoje = new Date().toISOString().slice(0, 10);
      baixar(`prancheta-backup-${hoje}.json`, JSON.stringify({ versao: 1, exportadoEm: new Date().toISOString(), dados }, null, 2), 'application/json');
      App.toast('Backup gerado ✓');
    };

    document.getElementById('imp-json').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (!confirm('Restaurar um backup SUBSTITUI todos os dados atuais do app. Continuar?')) return;
      const rd = new FileReader();
      rd.onload = async () => {
        try {
          const obj = JSON.parse(rd.result);
          if (!obj.dados) throw new Error('arquivo inválido');
          for (const l of ['turmas', 'alunos', 'questoes', 'provas', 'correcoes', 'config']) {
            await DB.clear(l);
            if (obj.dados[l] && obj.dados[l].length) await DB.bulkPutRaw(l, obj.dados[l]);
          }
          App.toast('Backup restaurado ✓');
          App.ir();
        } catch (err) {
          alert('Não consegui ler este arquivo de backup: ' + err.message);
        }
      };
      rd.readAsText(f);
    };
  }

  return { render, csv, syncExport, syncImport };
})();
