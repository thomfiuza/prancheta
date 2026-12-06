#!/usr/bin/env python3
"""Teste de ponta a ponta do Prancheta (Fase 1).
Sobe o app localmente, executa o fluxo completo pela interface e valida a
leitura óptica do cartão-resposta com uma marcação sintética."""
import json
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

PORTA = 8791
BASE = f"http://localhost:{PORTA}"
RESPOSTAS_MARCADAS = ["C", "A", "E"]  # o que o "aluno" vai marcar


def log(msg):
    print(f"  → {msg}")


def main():
    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORTA)],
        cwd="/home/user/prancheta-app",
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    time.sleep(1.0)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 420, "height": 900})
            erros = []
            page.on("pageerror", lambda e: erros.append(str(e)))
            page.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)

            # 0. banco limpo
            page.goto(BASE)
            page.evaluate("indexedDB.deleteDatabase('prancheta-db')")
            page.reload()
            page.wait_for_selector("text=Primeiros passos")
            log("app abriu com banco limpo")

            # 1. turma + alunos pela interface
            page.click("#nav a[data-rota='turmas']")
            page.fill("#nova-turma", "2º Edificações B")
            page.click("#add-turma")
            page.wait_for_selector("text=Turma criada", timeout=3000)
            page.click("text=2º Edificações B")
            page.fill("#cola-nomes", "1. Ana Beatriz Silva\n2. Bruno Costa\n3. Carla Souza\n4. Diego Ramos\n5. Elisa Ferreira")
            page.click("#importar")
            page.wait_for_selector("text=5 aluno(s)")
            log("turma criada com 5 alunos importados")

            # 2. três questões objetivas (gabaritos C, A, E)
            gabaritos = ["C", "A", "E"]
            for i, gab in enumerate(gabaritos):
                page.click("#nav a[data-rota='banco']")
                page.wait_for_selector("#toggle-form")
                if not page.locator("#q-enun").is_visible():
                    page.click("#toggle-form")
                page.wait_for_selector("#q-enun", state="visible")
                page.fill("#q-tema", "Perspectiva")
                page.fill("#q-enun", f"Questão de teste número {i+1}: assinale a alternativa correta.")
                for letra, txt in zip("ABCDE", ["alfa", "beta", "gama", "delta", "epsilon"]):
                    page.fill(f"#alt-{letra}", f"{txt} {i+1}")
                page.click(f"#correta-chips .chip[data-c='{gab}']")
                page.click("#salvar-q")
                page.wait_for_selector(f"text=Questão de teste número {i+1}", timeout=3000)
            log("3 questões guardadas no banco")

            # 3. montar prova
            page.click("#nav a[data-rota='provas']")
            page.click("#nova")
            page.fill("#p-titulo", "Avaliação 1 — Teste E2E")
            page.fill("#p-data", "2026-10-20")
            for linha in page.query_selector_all("#picker .linha"):
                linha.click()
            page.click("#salvar-prova")
            page.wait_for_selector("text=Gabarito da parte objetiva")
            log("prova montada com gabarito C, A, E")

            # 4. tela de impressão: 1 prova + 5 cartões
            page.click("#btn-imprimir")
            page.wait_for_selector("#print-area svg.aluno-card", state="attached")
            n_cards = page.locator("#print-area svg.aluno-card").count()
            assert n_cards == 5, f"esperava 5 cartões, vieram {n_cards}"
            page.wait_for_selector("#preview-card svg")  # preview já aparece sozinho
            page.screenshot(path="/home/user/shots/05-imprimir.png")
            log("tela de impressão com 5 cartões personalizados")

            # 5. leitura óptica: rasteriza o 1º cartão, marca respostas, lê
            resultado = page.evaluate("""async ([marcadas]) => {
              const svg = document.querySelector('#print-area svg.aluno-card').outerHTML;
              const img = new Image();
              img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
              await img.decode();
              // canvas "da câmera" com leve rotação e sombra
              const cv = document.createElement('canvas');
              cv.width = 1100; cv.height = 1500;
              const c = cv.getContext('2d');
              c.fillStyle = '#cfcfcf'; c.fillRect(0, 0, cv.width, cv.height);
              c.translate(550, 750); c.rotate(0.015); c.translate(-550, -750);
              c.drawImage(img, 50, 40, 1000, 1414);
              const mapa = (x, y) => {
                const rad = 0.015, cx = x + 50, cy = y + 40;
                const dx = cx - 550, dy = cy - 750;
                return [550 + dx * Math.cos(rad) - dy * Math.sin(rad),
                        750 + dx * Math.sin(rad) + dy * Math.cos(rad)];
              };
              const n = 3;
              c.fillStyle = '#000';
              marcadas.forEach((letra, i) => {
                const k = 'ABCDE'.indexOf(letra);
                const pos = Card.respostaPos(i, n).bolhas[k];
                const [mx, my] = mapa(pos[0], pos[1]);
                c.beginPath(); c.arc(mx, my, 12, 0, 7); c.fill();
              });
              const r = Vision.lerCartao(cv, n);
              return { ...r };
            }""", [RESPOSTAS_MARCADAS])
            print("  leitura óptica:", json.dumps(resultado, ensure_ascii=False))
            assert resultado["ok"], f"leitura falhou: {resultado}"
            assert resultado["alunoCode"] == 1, f"aluno errado: {resultado['alunoCode']}"
            assert resultado["respostas"] == RESPOSTAS_MARCADAS, f"respostas erradas: {resultado['respostas']}"
            assert not resultado["flags"], f"flags inesperadas: {resultado['flags']}"
            log("cartão lido: aluno #001, respostas C, A, E — corretas")

            # 6. nota e diário
            nota = page.evaluate("""([resp]) => {
              return (async () => {
                const provas = await DB.all('provas');
                const prova = provas[0];
                const alunos = (await DB.all('alunos')).filter(a => a.turmaId === prova.turmaId);
                const aluno = alunos.find(a => a.codigo === 1); // o cartão lido foi o da aluna #001
                const g = Grading.nota(prova, resp);
                await DB.put('correcoes', {
                  id: uid(), provaId: prova.id, alunoId: aluno.id, codigoAluno: aluno.codigo,
                  respostas: resp, nota: g.nota, acertos: g.acertos, total: g.total,
                  flags: [], criadaEm: new Date().toISOString(),
                });
                return { nota: g.nota, csv: await Diario.csv(prova.turmaId) };
              })();
            }""", [RESPOSTAS_MARCADAS])
            print("  CSV obtido:", repr(nota["csv"][:300]), "| nota:", nota["nota"])
            assert nota["nota"] == 10.0, f"nota errada: {nota['nota']}"
            assert "Ana Beatriz Silva" in nota["csv"] and '"10"' in nota["csv"], "CSV do diário incorreto"
            log("nota 10 calculada e diário/CSV consistentes")

            # 7. telas para conferência visual
            page.goto(BASE + "/#/")
            page.wait_for_selector(".grade-cards")
            page.screenshot(path="/home/user/shots/01-inicio.png")
            page.click("#nav a[data-rota='banco']")
            page.wait_for_selector(".lista .linha")
            page.screenshot(path="/home/user/shots/02-banco.png")
            page.click("#nav a[data-rota='corrigir']")
            page.wait_for_selector(".lista .linha")
            page.screenshot(path="/home/user/shots/03-corrigir.png")
            page.click("#nav a[data-rota='diario']")
            page.wait_for_selector("#matriz table")
            assert "Média" in page.inner_text("#matriz")
            page.screenshot(path="/home/user/shots/04-diario.png")
            page.goto(BASE + "/#/ajuda")
            page.wait_for_selector("text=Como instalar no celular")
            page.screenshot(path="/home/user/shots/06-ajuda.png")
            log("capturas de tela salvas em /home/user/shots/")

            # 8. sincronização entre aparelhos (segundo contexto = segundo aparelho)
            log("testando sincronização entre aparelhos…")
            ctx_b = browser.new_context()
            pb = ctx_b.new_page()
            pb.goto(BASE)
            pb.wait_for_selector("#nav")

            sync_a = page.evaluate("Diario.syncExport(true)")
            res_imp = pb.evaluate("(txt) => Diario.syncImport(txt)", sync_a)
            assert res_imp["novos"] >= 11, res_imp  # turma + 5 alunos + 3 questões + prova + correção
            assert len(pb.evaluate("DB.all('turmas')")) == 1
            log("aparelho B recebeu tudo do aparelho A (mescla sem substituir)")

            pb.evaluate("""(async () => {
              const t = (await DB.all('turmas'))[0];
              t.nome = '2º Edificações B (revisado)';
              await DB.put('turmas', t);
            })()""")
            sync_b = pb.evaluate("Diario.syncExport(true)")
            res_a = page.evaluate("(txt) => Diario.syncImport(txt)", sync_b)
            assert res_a["atualizados"] >= 1, res_a
            nome_a = page.evaluate("(async () => (await DB.all('turmas'))[0].nome)()")
            assert "revisado" in nome_a, nome_a
            log("edição no B chegou no A (quem mudou por último vence)")

            page.evaluate("""(async () => {
              const t = (await DB.all('turmas'))[0];
              await DB.del('turmas', t.id);
            })()""")
            sync_a2 = page.evaluate("Diario.syncExport(true)")
            res_b2 = pb.evaluate("(txt) => Diario.syncImport(txt)", sync_a2)
            assert res_b2["removidos"] >= 1, res_b2
            assert len(pb.evaluate("DB.all('turmas')")) == 0
            ctx_b.close()
            log("exclusão no A viajou e removeu no B (lápides funcionam)")

            # 9. importação de provas prontas (PDF e Word) + nuvem escondida sem config
            log("testando importação de PDF/Word…")
            try:
                import pymupdf
            except ImportError:
                import fitz as pymupdf
            doc = pymupdf.open()
            pg = doc.new_page()
            pg.insert_text((72, 120), "Questao importada de PDF - perspectiva isometrica", fontsize=16)
            doc.save("/tmp/teste-prova.pdf")
            doc.close()
            import docx
            d = docx.Document()
            d.add_paragraph("Questao importada de Word sobre escala 1:50")
            d.save("/tmp/teste-questoes.docx")

            page.click("#nav a[data-rota='banco']")
            page.wait_for_selector("#imp-arq", state="attached")
            antes = len(page.evaluate("DB.all('questoes')"))
            page.set_input_files("#imp-arq", "/tmp/teste-prova.pdf")
            page.wait_for_selector("text=página 1 de 1", timeout=10000)
            page.set_input_files("#imp-arq", "/tmp/teste-questoes.docx")
            page.wait_for_selector("text=Questao importada de Word sobre escala", timeout=10000)
            itens = page.evaluate("DB.all('questoes')")
            assert len(itens) == antes + 2, f"esperava +2 itens, veio {len(itens) - antes}"
            pdf_item = [q for q in itens if "página 1 de 1" in (q.get("enunciado") or "")]
            word_item = [q for q in itens if "escala 1:50" in (q.get("enunciado") or "")]
            assert pdf_item and pdf_item[0]["imagem"].startswith("data:image/jpeg"), "PDF não virou imagem"
            assert word_item, "texto do Word não virou item"
            log("PDF virou item com imagem de página; Word virou item de texto ✓")

            page.click("#nav a[data-rota='diario']")
            page.wait_for_selector("h1:has-text('Diário')")
            assert page.locator("#nuvem-estado").count() == 0, "nuvem deveria ficar escondida sem firebase-config"
            log("nuvem corretamente escondida (config ainda é o de exemplo)")

            browser.close()
            if erros:
                print("\nERROS DE CONSOLE/PÁGINA:")
                for e in erros:
                    print("  !", e)
                return 1
            print("\n✅ E2E PASSOU — fluxo completo funcionando")
            return 0
    finally:
        server.terminate()


if __name__ == "__main__":
    sys.exit(main())
