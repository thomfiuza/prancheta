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

            # aparelho zerado precisa conseguir se conectar à nuvem (destrava o 1º pareamento)
            page.click("#nav a[data-rota='diario']")
            page.wait_for_selector("#nuvem-codigo", state="visible", timeout=5000)
            log("aparelho zerado já mostra o cartão da nuvem ✓")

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
            gab = pymupdf.open()
            pgg = gab.new_page()
            pgg.insert_text((72, 120), "GABARITO: vista isometrica resolvida", fontsize=16)
            gab.save("/tmp/teste-gabarito.pdf")
            gab.close()
            import docx
            d = docx.Document()
            d.add_paragraph("Questao importada de Word sobre escala 1:50")
            d.save("/tmp/teste-questoes.docx")

            page.click("#nav a[data-rota='banco']")
            page.wait_for_selector("#imp-arq", state="attached")
            antes = len(page.evaluate("DB.all('questoes')"))
            page.set_input_files("#imp-arq", "/tmp/teste-prova.pdf")
            page.wait_for_selector("text=página 1 de 1", timeout=10000)
            # oferta de gabarito aparece e pareia página a página
            page.wait_for_selector("#imp-gabarito", state="attached", timeout=5000)
            page.set_input_files("#imp-gabarito", "/tmp/teste-gabarito.pdf")
            page.wait_for_selector("text=Gabarito anexado", timeout=10000)
            gab_item = page.evaluate("""(async () =>
              (await DB.all('questoes')).find(q => (q.enunciado||'').includes('página 1 de 1'))
            )()""")
            assert gab_item and str(gab_item.get("gabaritoImagem") or "").startswith("data:image/jpeg"), \
                "gabarito não foi pareado ao item do PDF"
            log("gabarito da prova importado e pareado página a página ✓")

            page.set_input_files("#imp-arq", "/tmp/teste-questoes.docx")
            page.wait_for_selector("text=Questao importada de Word sobre escala", timeout=10000)
            itens = page.evaluate("DB.all('questoes')")
            assert len(itens) == antes + 2, f"esperava +2 itens, veio {len(itens) - antes}"
            pdf_item = [q for q in itens if "página 1 de 1" in (q.get("enunciado") or "")]
            word_item = [q for q in itens if "escala 1:50" in (q.get("enunciado") or "")]
            assert pdf_item and pdf_item[0]["imagem"].startswith("data:image/jpeg"), "PDF não virou imagem"
            assert word_item, "texto do Word não virou item"
            log("PDF virou item com imagem de página; Word virou item de texto ✓")

            # 10. correção assistida da parte prática (desenho): objetiva 1 ponto certa + prática nota 8 → 9,0
            log("testando correção assistida da parte prática…")
            # turma nova (a anterior foi apagada no teste de lápides)
            page.click("#nav a[data-rota='turmas']")
            page.fill("#nova-turma", "3º Edificações A")
            page.click("#add-turma")
            page.wait_for_selector("text=Turma criada", timeout=3000)
            page.click("text=3º Edificações A")
            page.fill("#cola-nomes", "1. Ana Beatriz Silva\n2. Bruno Costa")
            page.click("#importar")
            page.wait_for_selector("text=2 aluno(s)")
            page.click("#nav a[data-rota='provas']")
            page.click("#nova")
            page.fill("#p-titulo", "Avaliação 2 — Com desenho")
            page.fill("#p-data", "2026-10-22")
            page.locator("#picker .linha", has_text="Questão de teste número 1").click()
            page.locator("#picker .linha", has_text="página 1 de 1").click()
            page.fill("#p-criterios", "sem escala −2\nfaltou cotagem −1\ntraço fraco −0,5")
            page.click("#salvar-prova")
            page.wait_for_selector("text=Gabarito da parte objetiva")
            prova2 = page.evaluate("(async () => (await DB.all('provas')).find(p => p.titulo.includes('Com desenho')))()")
            assert len(prova2["cardItens"]) == 1 and len(prova2["praticas"]) == 1, prova2
            assert [c["desconto"] for c in prova2.get("criterios", [])] == [2, 1, 0.5], prova2.get("criterios")
            log("prova com desenho salva com 3 critérios de desconto ✓")

            cartao_png = page.evaluate("""async ([provaId]) => {
              const prova = await DB.get('provas', provaId);
              const aluno = (await DB.all('alunos')).filter(a => a.turmaId === prova.turmaId)
                .sort((a, b) => a.codigo - b.codigo)[0];
              const svg = Card.svgCartao({
                titulo: prova.titulo, escola: '', professor: '', turmaNome: '', dataProva: '',
                provaCode: prova.code, alunoNome: aluno.nome, alunoCode: aluno.codigo,
                nQuestoes: prova.cardItens.length,
              });
              const img = new Image();
              img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
              await img.decode();
              const cv = document.createElement('canvas');
              cv.width = 1050; cv.height = 1454;
              const c = cv.getContext('2d');
              c.fillStyle = '#ffffff'; c.fillRect(0, 0, cv.width, cv.height);
              c.drawImage(img, 50, 40, 1000, 1414);
              const k = 'ABCDE'.indexOf(prova.cardItens[0].correta);
              const pos = Card.respostaPos(0, prova.cardItens.length).bolhas[k];
              c.fillStyle = '#000';
              c.beginPath(); c.arc(pos[0] + 50, pos[1] + 40, 12, 0, 7); c.fill();
              return cv.toDataURL('image/png');
            }""", [prova2["id"]])
            import base64
            with open("/tmp/cartao2.png", "wb") as fp:
                fp.write(base64.b64decode(cartao_png.split(",", 1)[1]))

            page.goto(BASE + "/#/corrigir/" + prova2["id"])
            page.wait_for_selector("#foto-cartao", state="attached")
            page.set_input_files("#foto-cartao", "/tmp/cartao2.png")
            page.wait_for_selector("#salvar-corr", timeout=10000)
            assert "Ana Beatriz Silva" in page.inner_text(".resultado-correcao")
            assert page.locator("#nota-prat-0").count() == 1, "campo de nota da prática não apareceu"
            # critérios de desconto: marca "sem escala" (−2) e "traço fraco" (−0,5) → sugestão 7,5
            page.check('[data-crit-k="0"][data-r="sem escala"]')
            page.check('[data-crit-k="0"][data-r="traço fraco"]')
            assert page.input_value("#nota-prat-0") == "7.5", page.input_value("#nota-prat-0")
            page.wait_for_selector("text=Nota: 8.8", timeout=5000)
            page.click("#salvar-corr")
            page.wait_for_selector("#salvar-corr", state="detached", timeout=8000)
            corr2 = page.evaluate("""async ([pid]) =>
              (await DB.all('correcoes')).find(c => c.provaId === pid)
            """, [prova2["id"]])
            assert corr2["nota"] == 8.8, f"nota combinada errada: {corr2['nota']}"
            prat = list(corr2.get("praticas", {}).values())
            assert prat == [7.5], f"nota da prática não registrada: {corr2.get('praticas')}"
            descontos = list(corr2.get("descontos", {}).values())
            assert len(descontos) == 1 and len(descontos[0]) == 2, f"descontos não registrados: {corr2.get('descontos')}"
            log("critérios de desconto: 10 − 2 − 0,5 = 7,5 na prática → nota final 8,8 ✓")

            page.click("#nav a[data-rota='diario']")
            page.wait_for_selector("h1:has-text('Diário')")
            page.wait_for_selector("#nuvem-codigo", state="visible", timeout=5000)
            log("cartão da nuvem visível com campo de código do espaço ✓")

            # 11. a Tesoura: foto de folha → separa questões e remove o carimbo
            log("testando a Tesoura (separação de folha fotografada)…")
            from PIL import Image, ImageDraw
            folha = Image.new('L', (800, 1100), 250)
            dd = ImageDraw.Draw(folha)
            dd.rectangle([30, 30, 770, 1065], outline=10, width=5)          # moldura
            dd.line([30, 500, 770, 500], fill=10, width=5)                  # divisória
            for bx, by in ((150, 150), (450, 250), (250, 700), (500, 800)): # "desenhos"
                dd.line([bx, by, bx + 180, by + 90], fill=30, width=3)
                dd.line([bx + 180, by + 90, bx + 60, by + 160], fill=30, width=3)
            for yy in (935, 975, 1015):                                     # carimbo (grade)
                dd.line([30, yy, 770, yy], fill=10, width=4)
            for xx in (200, 400, 600):
                dd.line([xx, 935, xx, 1015], fill=10, width=4)
            mesa = Image.new('L', (1000, 1380), 120)                        # mesa escura
            mesa.paste(folha.rotate(2.5, resample=Image.BILINEAR, expand=False, fillcolor=250), (100, 130))
            mesa.save("/tmp/folha-teste.png")

            antes_t = len(page.evaluate("DB.all('questoes')"))
            page.click("#nav a[data-rota='banco']")
            page.wait_for_selector("#imp-arq", state="attached")
            page.set_input_files("#imp-arq", "/tmp/folha-teste.png")
            page.wait_for_selector("#cort-ok", timeout=15000)
            assert "2 questão" in page.inner_text("#cort-ok"), page.inner_text("#cort-ok")
            assert "carimbo" in page.inner_text(".cartao")
            page.click("#cort-ok")
            page.wait_for_selector("text=guardadas, sem o carimbo", timeout=15000)
            itens_t = page.evaluate("DB.all('questoes')")
            assert len(itens_t) == antes_t + 2, f"esperava +2 itens, veio {len(itens_t) - antes_t}"
            dims = page.evaluate("""async () => {
              const qs = (await DB.all('questoes')).filter(q => (q.enunciado||'').startsWith('Questão '));
              const medir = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i.height); i.src = src; });
              return Promise.all(qs.slice(-2).map(q => medir(q.imagem)));
            }""")
            assert all(h < 500 for h in dims), f"carimbo parece não ter saído: alturas {dims}"
            log("folha separada em 2 questões e carimbo removido ✓")

            # 12. lote: várias fotos de uma vez, uma confirmação por folha
            log("testando importação em lote (2 fotos de uma vez)…")
            antes_l = len(page.evaluate("DB.all('questoes')"))
            page.set_input_files("#imp-arq", ["/tmp/folha-teste.png", "/tmp/folha-teste.png"])
            page.wait_for_selector("#cort-ok", timeout=15000)
            assert "Folha 1 de 2" in page.inner_text(".cartao")
            page.click("#cort-ok")
            page.wait_for_selector("text=Folha 2 de 2", timeout=15000)
            page.click("#cort-ok")
            page.wait_for_selector("#imp-arq", state="attached", timeout=10000)
            itens_l = len(page.evaluate("DB.all('questoes')"))
            assert itens_l == antes_l + 4, f"esperava +4 itens, veio {itens_l - antes_l}"
            log("lote de 2 folhas virou 4 questões, uma confirmação por folha ✓")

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
