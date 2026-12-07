/* Prancheta — Ajuda: como usar cada parte e como instalar no celular */
'use strict';
const Ajuda = (() => {

  function render(v) {
    const podeInstalar = !!App.deferredInstall;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    v.innerHTML = `
      <h1>Ajuda</h1>

      <div class="cartao">
        <h2 style="margin-top:0">O que o Prancheta faz (e o que não faz)</h2>
        <p>Ele cuida dos <strong>bastidores repetitivos</strong> da sua aula: guardar exercícios, montar provas, corrigir cartões-resposta e registrar notas.</p>
        <p><strong>Nada muda em sala:</strong> aula presencial, prova em papel, desenho na prancheta — e quem decide cada nota é sempre você.</p>
      </div>

      <div class="cartao">
        <h2 style="margin-top:0">O fluxo de cada avaliação</h2>
        <ol class="passos">
          <li><strong>Guardar</strong> seus exercícios e questões no <strong>Banco</strong> (uma vez só — fotografe a folha pronta).</li>
          <li><strong>Montar</strong> a prova em <strong>Provas</strong>, escolhendo os itens. O app gera a folha da prova e um <strong>cartão-resposta por aluno</strong>, já com nome e código.</li>
          <li><strong>Imprimir</strong> e aplicar em sala, como sempre.</li>
          <li><strong>Corrigir</strong>: em <strong>Corrigir</strong>, aponte a câmera para cada cartão. A nota aparece na hora e cai no Diário.</li>
          <li><strong>Conferir</strong> tudo no <strong>Diário</strong> e exportar a planilha quando precisar.</li>
        </ol>
      </div>

      <div class="cartao" id="instalar">
        <h2 style="margin-top:0">📱 Como instalar no celular</h2>
        <p class="mini">Depois de instalado, o Prancheta tem ícone próprio e funciona <strong>sem internet</strong>.</p>
        ${podeInstalar ? `
        <div class="okbox">Este aparelho pode instalar direto por aqui:</div>
        <div class="botao-linha"><button id="btn-instalar-direto">⬇️ Instalar agora</button></div>` : ''}
        <details class="ajuda-bloco" ${ios ? '' : 'open'}>
          <summary>Android (Chrome)</summary>
          <ol class="passos">
            <li>Abra o endereço do Prancheta no <strong>Chrome</strong>.</li>
            <li>Toque no menu <strong>⋮</strong> (canto superior direito).</li>
            <li>Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
            <li>Pronto: o ícone 📐 aparece entre os aplicativos.</li>
          </ol>
        </details>
        <details class="ajuda-bloco" ${ios ? 'open' : ''}>
          <summary>iPhone (Safari)</summary>
          <ol class="passos">
            <li>Abra o endereço do Prancheta no <strong>Safari</strong>.</li>
            <li>Toque no botão <strong>Compartilhar</strong> (quadrado com seta para cima).</li>
            <li>Role e toque em <strong>Adicionar à Tela de Início</strong>.</li>
            <li>Toque em <strong>Adicionar</strong>. Pronto!</li>
          </ol>
        </details>
        <details class="ajuda-bloco">
          <summary>Computador (Windows / Linux — Chrome ou Edge)</summary>
          <ol class="passos">
            <li>Abra o endereço do Prancheta no <strong>Chrome</strong> ou <strong>Edge</strong>.</li>
            <li>Olhe o lado direito da <strong>barra de endereço</strong>: vai aparecer um ícone de instalação (um monitoresinho com uma seta ⤓).</li>
            <li>Clique nele → <strong>Instalar</strong>.</li>
            <li>Pronto: o Prancheta abre em <strong>janela própria</strong>, com ícone no menu Iniciar e na barra de tarefas (dá para fixar).</li>
          </ol>
          <p class="mini">Não apareceu o ícone? Menu <strong>⋮</strong> → <strong>Salvar e compartilhar</strong> → <strong>Instalar página como app</strong> (no Edge: <strong>Aplicativos → Instalar</strong>). Firefox não instala — use Chrome ou Edge.</p>
          <p class="mini">No Mac (Safari): menu <strong>Arquivo → Adicionar ao Dock</strong>.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>🔄 Usar celular E computador juntos (sincronização)</summary>
          ${typeof Nuvem !== 'undefined' && Nuvem.configurada() ? `
          <p><strong>☁️ Modo automático (nuvem):</strong> em <strong>Diário → Sincronização automática</strong>, digite o <strong>código do espaço</strong> da família em cada aparelho — uma vez só. A partir daí, tudo se atualiza sozinho em segundos. Sem internet, o app guarda e acerta depois.</p>` : ''}
          <p><strong>📁 Modo por arquivo (sempre disponível, mesmo sem internet):</strong> cada aparelho guarda sua própria cópia dos dados. Para deixar os dois iguais manualmente:</p>
          <ol class="passos">
            <li>No aparelho onde você trabalhou: <strong>Diário → 📤 Exportar mudanças</strong>. No celular, dá para mandar o arquivo direto por WhatsApp ou e-mail.</li>
            <li>No outro aparelho: <strong>Diário → 📥 Importar mudanças</strong> e escolher o arquivo.</li>
            <li>Pronto! As mudanças se <strong>juntam</strong> — quem foi alterado por último vale, e nada é apagado à força.</li>
          </ol>
          <p><strong>Rotina que funciona melhor:</strong> 📱 celular <strong>fotografa</strong> folhas e <strong>corrige</strong> cartões · 💻 computador <strong>digita</strong> o Banco, <strong>monta</strong> provas e <strong>imprime</strong>.</p>
          <p class="mini" style="margin-bottom:0">💡 Dica: crie alunos e provas sempre no <strong>mesmo</strong> aparelho (ou sincronize antes), para os códigos nunca se repetirem. O <strong>Backup completo</strong> continua valendo como seguro contra perda do aparelho — ele, sim, substitui tudo ao restaurar.</p>
        </details>
        <div class="aviso" style="margin-bottom:0">⚠️ Os dados ficam <strong>no aparelho</strong>. Se trocar de celular ou computador, leve tudo junto com <strong>Diário → Backup completo</strong> (exportar no velho, restaurar no novo).</div>
      </div>

      <div class="cartao">
        <h2 style="margin-top:0">Dúvidas frequentes</h2>
        <details class="ajuda-bloco">
          <summary>Precisa de internet?</summary>
          <p>Não. Depois de aberto a primeira vez, tudo funciona offline — inclusive a correção por câmera.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>Os alunos precisam de celular?</summary>
          <p>Não. Eles recebem a prova e o cartão em papel e respondem de caneta, como sempre.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>E se o aluno rasurar o cartão?</summary>
          <p>O app avisa com um alerta amarelo e mostra a leitura questão a questão — você confere e decide antes de salvar.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>Corrigi errado. E agora?</summary>
          <p>É só fotografar o mesmo cartão de novo: a leitura nova <strong>substitui</strong> a anterior.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>Tenho provas prontas em PDF ou Word — como aproveito?</summary>
          <p>No <strong>Banco</strong>, toque em <strong>📄 Importar PDF/Word/foto</strong>: cada página do PDF vira um item (foto nítida da página); do Word (.docx), o texto e as imagens viram itens. Depois é só escolher esses itens ao montar a prova. Word antigo (.doc)? Abra no Word, "Salvar como" → .docx.</p>
          <p style="margin-bottom:0">📷 <strong>Fotografou uma folha de exercícios ou prancha?</strong> O app endireita a foto, <strong>separa cada questão</strong> pelas linhas da folha e <strong>remove o carimbo</strong> com nome do aluno — você confere os cortes na tela antes de guardar. E se tiver a <strong>folha resolvida</strong>, importe como gabarito logo em seguida: ela aparece na hora de corrigir.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>E as questões práticas (desenhos)?</summary>
          <p>Itens de desenho/prancha entram na prova como <strong>Parte 2 — correção manual</strong>. Na hora de corrigir, logo após a leitura do cartão, o app mostra a <strong>correção assistida</strong>: a resolução/gabarito de cada item na tela (se você anexou no Banco ou ao importar a prova), espaço para <strong>fotografar a resposta do aluno</strong> e a nota de cada item, de 0 a 10.</p>
          <p style="margin-bottom:0">A nota final combina objetivas e práticas conforme os <strong>pesos</strong> definidos na prova. Item prático em branco fica como "avaliar depois" e não entra na conta. A palavra final é sempre sua — o app só apresenta e registra.</p>
          <p style="margin-bottom:0">💡 <strong>Critérios de desconto:</strong> ao montar a prova (passo 3), você pode escrever os critérios, um por linha — ex.: <em>sem escala −2</em>, <em>faltou cotagem −1</em>. Na correção, eles viram caixinhas de marcar: a nota do item começa em 10 e cada marca desconta o valor indicado. Você pode ajustar o número final livremente.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>Como o app separa as questões de uma foto?</summary>
          <ol class="passos">
            <li><strong>Endireita</strong>: ele gira a imagem até as linhas da folha ficarem retas (automático).</li>
            <li><strong>Procura divisórias</strong>: linhas finas e escuras que cruzam a folha viram cortes propostos.</li>
            <li><strong>Reconhece o carimbo</strong>: a grade de campos do rodapé (nome, data, nota) é marcada para <strong>não entrar</strong> no Banco — dados do aluno ficam de fora.</li>
            <li><strong>Você confere</strong>: toque numa linha para tirar o corte, toque na imagem para criar um corte, e confirme. O app nunca decide sozinho.</li>
          </ol>
          <p style="margin-bottom:0">💡 Voltou da aula com várias folhas? Selecione <strong>várias fotos de uma vez</strong>: o app analisa uma por uma e você só confirma cada corte com um toque.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>Meus dados ficam aonde?</summary>
          <p>Tudo — turmas, alunos, banco de questões, fotos, provas, respostas e notas — fica <strong>dentro do navegador deste aparelho</strong>, num armazenamento interno que só este app enxerga.${typeof Nuvem !== 'undefined' && Nuvem.configurada() ? ' Se a <strong>nuvem</strong> estiver conectada, uma cópia sincronizada fica também no espaço da sua família (Firebase/Google), acessível apenas a quem tem o código.' : ' Nada é enviado para a internet: o site do GitHub só entrega o <em>programa</em>, nunca os seus dados.'}</p>
          <p style="margin-bottom:0">Por isso o backup (Diário → Backup completo) é seu amigo: ele empacota TUDO num arquivo só, para guardar ou levar a outro aparelho.</p>
        </details>
        <details class="ajuda-bloco">
          <summary>Meus dados ficam seguros se o app for atualizado?</summary>
          <p style="margin-bottom:0">Sim. Atualizações trocam apenas o <em>programa</em>; as suas informações ficam intactas. O que apaga os dados é <strong>desinstalar o app</strong> ou <strong>limpar os dados do navegador</strong> — evite essas duas coisas sem um backup antes.</p>
        </details>
      </div>

      <div class="cartao">
        <h2 style="margin-top:0">Dicas de impressão do cartão-resposta</h2>
        <ul>
          <li>Imprima em <strong>100% de escala</strong> (sem "ajustar à página").</li>
          <li>Papel sulfite comum, preto e branco, é suficiente.</li>
          <li>Confira se os <strong>4 quadrados dos cantos</strong> saíram nítidos e completos.</li>
          <li>Oriente os alunos a preencher a bolinha <strong>por inteiro</strong>, com caneta preta ou azul.</li>
        </ul>
      </div>`;

    if (podeInstalar) {
      document.getElementById('btn-instalar-direto').onclick = async () => {
        App.deferredInstall.prompt();
        await App.deferredInstall.userChoice;
        App.clearInstall();
        render(v);
      };
    }
  }

  return { render };
})();
