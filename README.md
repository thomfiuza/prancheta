# 📐 Prancheta

Assistente pessoal da professora de Desenho Técnico: banco de exercícios, gerador de provas em PDF com cartão-resposta personalizado, correção da parte objetiva **apontando a câmera do celular** e diário de notas — tudo **offline**, com os dados **guardados somente no aparelho**.

Feito sob medida para uso em sala 100% presencial e de papel: o app cuida só dos bastidores repetitivos.

## O que já funciona (Fase 1)

- 👥 **Turmas e alunos** — cole a lista de nomes de uma vez; cada aluno recebe um código de 3 dígitos.
- 🗂️ **Banco de questões** — digite questões objetivas (A–E), fotografe folhas de exercício **ou importe provas prontas em PDF/Word** (cada página vira um item); etiquete por tema e dificuldade.
- ✂️ **A Tesoura** — ao importar a **foto de uma folha/prancha**, o app endireita a imagem, **separa cada questão** pelas divisórias e **remove o carimbo com dados do aluno**; a professora confere os cortes na tela antes de guardar. A folha resolvida pode ser importada em seguida e pareada como gabarito.
- 📝 **Montagem de prova** — escolha itens do banco, defina pesos, e gere uma página de impressão com: a prova (Parte 1 objetiva + Parte 2 prática) e **um cartão-resposta por aluno**, já com nome e códigos preenchidos. Imprima ou salve em PDF (escala 100%).
- 📷 **Correção por câmera** — aponte para o cartão: o app encontra os 4 quadrados-guia, lê os códigos e as bolhas, compara com o gabarito e registra a nota. Rasuras e marcações duplas são sinalizadas para revisão — a palavra final é sempre da professora. No computador, dá para ler a partir de uma foto do cartão.
- ✏️ **Correção assistida da parte prática (desenhos)** — importe a prova em PDF e, logo em seguida, a **prova resolvida (gabarito)**: o app pareia página a página. Na correção, a resolução aparece na tela ao lado da nota de cada item prático (0–10, com peso), com opção de fotografar a resposta do aluno como evidência. **Critérios de desconto** definidos na prova (ex.: "sem escala −2") viram caixinhas de marcar que calculam a sugestão de nota. A nota final combina objetivas e práticas automaticamente.
- 📊 **Diário** — matriz de notas por turma com médias, exportação em CSV (abre no Excel) e **backup completo em JSON** (restaurável).
- 🔄 **Sincronização entre aparelhos** — dois modos: **nuvem automática** (opcional, via Firebase gratuito: mudanças aparecem sozinhas em segundos em todos os aparelhos com o mesmo "código do espaço") e **por arquivo** (exporta só as mudanças e mescla no outro aparelho, sem internet e sem conta). Celular fotografa e corrige, computador organiza e imprime.

## Ativando a nuvem (opcional, gratuito)

Sem este passo o app funciona 100% offline e a nuvem fica escondida. Para ativar:

1. Crie um projeto grátis em <https://console.firebase.google.com> (plano Spark).
2. Em **Authentication → Começar**, ative o provedor **Anônimo**.
3. Em **Firestore Database → Criar banco**, modo de produção, e publique estas regras:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /espacos/{espaco}/{colecao}/{docId} {
         allow read, write: if request.auth != null;
       }
     }
   }
   ```

4. Em **Configurações do projeto → Seus apps → Web (`</>`)**, registre o app e copie `apiKey`, `authDomain`, `projectId` e `appId` para `js/firebase-config.js` (substituindo os valores de exemplo).
5. Faça deploy. No app: **Diário → Sincronização automática →** invente um **código do espaço** (ex.: `PRANCHA-2026`) e digite o mesmo código em cada aparelho.

Segurança: qualquer aparelho que souber o código do espaço lê/escreve os dados — trate o código como uma chave de casa. As chaves do `firebase-config.js` não são secretas por natureza (a porta é a regra acima).

## O que vem nas próximas fases

- **Fase 2 — A Lupa**: correção assistida de pranchas (foto endireitada + gabarito sobreposto com transparência + códigos de erro + rubrica de pesos).
- **Fase 1.5**: embaralhar ordem das questões por aluno; questões de múltipla escolha com 4 alternativas impressas; edição de itens do banco.

## Rodando localmente

Qualquer servidor de arquivos estáticos serve (por causa da câmera, precisa ser `http://localhost` ou HTTPS):

```bash
cd prancheta-app
python3 -m http.server 8080
# abra http://localhost:8080
```

## Publicando no GitHub Pages (grátis, com HTTPS)

1. Crie uma conta em <https://github.com> (se ainda não tiver).
2. Crie um repositório **público** chamado `prancheta` (botão *New* → nome → *Create repository*).
3. No computador, dentro da pasta `prancheta-app`:

   ```bash
   git remote add origin https://github.com/SEU-USUARIO/prancheta.git
   git push -u origin main
   ```

4. No GitHub: **Settings → Pages → Source: "Deploy from a branch" → Branch: `main` / `/ (root)` → Save**.
5. Em ~1 minuto o app estará no ar em `https://SEU-USUARIO.github.io/prancheta/`.

## Instalando no celular da professora

- **Android (Chrome)**: abra o endereço → menu ⋮ → **Instalar app** / **Adicionar à tela inicial**.
- **iPhone (Safari)**: abra o endereço → botão Compartilhar → **Adicionar à Tela de Início**.

Depois disso funciona **sem internet**, com ícone próprio. Lembre de exportar o backup (Diário → Backup completo) de tempos em tempos.

## Testes

`test/e2e.py` executa um teste de ponta a ponta (Playwright): cadastra turma/alunos, cria questões, monta prova, gera o cartão, marca respostas sintéticas e verifica a leitura óptica e o cálculo da nota.

```bash
pip install playwright && playwright install chromium
python test/e2e.py
```

## Privacidade

Por padrão, nenhum dado sai do aparelho: IndexedDB local, sem servidores, sem contas, sem rastreamento. As únicas saídas são iniciadas pela professora: exportar arquivo (CSV/backup/sincronização) ou ativar a nuvem opcional (aí uma cópia sincronizada fica no Firebase, no espaço protegido pelo código dela).
