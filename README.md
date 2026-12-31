# carOptimizer — v0.5 alpha

Laboratório de assets de veículos para **Costa de Aramar**, com foco na otimização para mobile. A ferramenta funciona no navegador: não gera veículos novos por procedimento ou IA, nem altera o desenho do carro.

## Fluxo de trabalho

1. Escolha um dos 40 veículos do catálogo de Costa de Aramar (ou cadastre um novo nome). A referência real, fabricante e ano vêm do catálogo do jogo e podem ser pesquisados. Nos cadastros locais, a inspiração é opcional.
2. Importe um modelo estático GLB exportado no Meshy. Cada importação cria uma versão independente, associada ao veículo.
3. Visualize o veículo atual do jogo, o GLB original ou uma cópia otimizada. Use Comparar para ver os modelos lado a lado.
4. Defina a meta de triângulos, a qualidade da simplificação e a resolução máxima das texturas (por padrão, sem redimensionamento).
5. Otimize e compare os resultados de geometria, materiais, texturas e tamanho do arquivo.
6. Exporte o GLB otimizado ou recupere o arquivo original exatamente como foi importado. Reotimizar substitui somente a cópia otimizada da versão selecionada.

## Exportação no celular

- Os botões Baixar GLB são links reais para o arquivo binário, mantidos enquanto a versão estiver selecionada. Guardar na biblioteca local não grava na pasta Download.
- Confira os downloads do navegador; como alternativa, prepare e baixe um ZIP contendo o GLB sem modificar seus bytes. Em navegadores compatíveis também é possível compartilhar o arquivo ou escolher uma pasta pelo seletor nativo.
- O site não pode assegurar o destino de um download comum nem confirmar que o gerenciador de downloads do Android o concluiu.

## Preservação visual

A simplificação usa meshoptimizer, preserva grupos de materiais, UVs e atributos relevantes, e não aplica tunagem ou sombreamento low-poly artificial. A pintura seletiva é opcional. A qualidade Alta protege bordas. A meta de triângulos pode não ser atingida se a malha exigir maior preservação. A geometria e a aparência podem mudar com reduções agressivas; confira visualmente antes de integrar ao jogo. O exportador pode reempacotar materiais e texturas. O original é mantido byte a byte.

A visualização é normalizada apenas para comparação; a escala percentual é aplicada à cópia exportada, não ao original. A orientação original permanece. A referência atual do jogo reproduz a implementação existente do catálogo e seus modelos. Ela não é um gerador de modelos novos.

## Armazenamento e compatibilidade

- Os GLBs e os cadastros ficam no IndexedDB do navegador, localmente no dispositivo e na origem do site. Não são enviados a um servidor ou ao GitHub. Exporte backups antes de limpar os dados do navegador.
- Requer WebGL e IndexedDB. A otimização funciona com GLB 2.0 estático, sem rig, morph targets, animações ou extensões de compressão Draco/KTX2 sem decodificador. Arquivos muito grandes podem exceder a memória do celular.
- Esta ferramenta não modifica Costa de Aramar automaticamente; o GLB final precisa ser integrado ao jogo.
- Não é um benchmark do motor do jogo.

## Desenvolvimento e deploy

```sh
npm ci
npm run build
```

O build produz `dist/index.html`. O Vercel está configurado para publicar `dist` como site estático. O catálogo em `game/` é uma cópia dos arquivos de veículos do projeto Costa de Aramar, usada como referência de comparação.

## v0.5 Alpha: preparação de rodas e texturas

- Selecione um GLB, marque **Separar quatro rodas**, confira o eixo longitudinal (detecção pelo maior eixo X/Z) e o sentido da dianteira. As posições iniciais são estimadas a partir dos vértices próximos ao chão e às laterais; ajuste individualmente centro longitudinal (0 = mínimo do eixo, 100 = máximo), altura, raio relativo ao comprimento, profundidade desde a lateral e pivô lateral.
- Clique **Otimizar cópia** (100% de triângulos para inspecionar sem simplificação). Os recortes são por centroide de triângulos; UVs e atributos são copiados, não há geração de pneus nem fechamento automático dos cortes. Em malhas fundidas podem ficar trechos de para-lama junto às rodas ou lacunas, portanto ajuste e revise antes de integrar.
- GLB contém grupos `wheelFrontL/R`, `wheelRearL/R` com filhos `*_spin` e uma carroceria `carBody`. As dianteiras esterçam em Y; o eixo de giro X/Z depende da orientação do modelo (extras wheelSpin/axis). O teste no visualizador não é exportado. Não modifica a implementação de importação do jogo.
- A escala padrão é 100%; o botão 125% aumenta em 25%. O original fica intacto.
- Abra **Texturas e pintura**, selecione um material, opcionalmente troque a textura base (PNG/JPG/WebP até 4096 px), veja UVs e desenhe a máscara no atlas ou importe uma máscara branca/preta. A máscara preserva os pixels externos e o alpha, com cor modulada pela luminosidade e pelo fator de material. Para um material realmente exclusivo da carroceria, pode-se confirmar pintura integral. A troca de textura e acabamento afetam todo o material selecionado, mesmo se ele incluir detalhes. Com separação, a pintura é aplicada apenas à parte classificada como carroceria. A paleta vem de `PAINT_SWATCHES` do catálogo real do Costa de Aramar (14 cores).
- A textura resultante fica embutida no GLB otimizado persistido. Máscara e imagem de edição não são guardadas como projeto editável; ao reabrir e reotimizar, selecione novamente as alterações desejadas. Cada otimização parte do original. Escolha outra versão no catálogo para guardar resultados diferentes.
- Os controles de download GLB/ZIP e compartilhamento da v0.4 foram preservados.

### Testes
`npm run build` e `npm test` (partição, UV, pivôs, GLB, escala, máscara). Para teste geométrico opcional com arquivos reais locais: `node tests/check-meshy.mjs caminho1.glb caminho2.glb` — omite imagens durante teste Node, preserva os dados da malha. Os GLBs de usuário não fazem parte do repositório. Responsividade e download Android físico precisam de validação no dispositivo; o ambiente local não tinha binário Chromium funcional.

### v0.5.0-alpha.2 — Textura mobile e pintura rápida

1. Escolha a nova cor da paleta. Use **Conta-gotas no carro 3D** e toque na superfície do material selecionado, ou toque diretamente no atlas com a ferramenta Conta-gotas.
2. Ajuste a tolerância de cor, depois refine a máscara com pincel e borracha. A seleção é por similaridade RGB, não por segmentação semântica: vidros, faróis e outros detalhes de tom semelhante podem ser selecionados. Utilize a máscara visual para conferir.
3. Use **Prévia 3D da pintura** para conferir com textura de até 512 px. Esta prévia é temporária, sem simplificar a geometria ou sobrescrever o GLB. A opção Meshy original permite restaurar a prévia original. Com rodas separadas, a exportação limita a pintura ao material de carroceria; a prévia rápida não recorta as rodas.
4. Na seção avançada, importe textura ou máscara, ajuste acabamento e escolha a resolução da textura editada (1024 px padrão mobile; 2048 no desktop; original opcional). A resolução final nunca excede o limite da otimização, quando definido. Texturas não editadas continuam intactas salvo esse limite.
5. Use **Otimizar cópia** para salvar o resultado; o arquivo original permanece byte a byte.

O atlas é carregado apenas com o editor aberto. A prévia usa 384/512 px, pincel com composição de canvas e atualização limitada a um frame; o UV é cacheado e amostrado em até 2.500 triângulos, não reconstruído a cada toque. O mapa UV exportado não é reduzido por essa visualização. A pintura final processa faixas de até 96 linhas cedendo tempo ao navegador. Os materiais PBR e outros mapas são mantidos; a cor é ajustada em relação à luminosidade média da região selecionada para preservar diferença de luz/sombra. A renderização WebGL fica suspensa quando a prévia está fora da tela ou durante operações de exportação, com limite de 30 FPS em mobile. Não é uma solução de segmentação por IA; o conta-gotas 3D lê UV0/UV1 de um material existente.

Testes: `npm test` (9 testes incluindo orçamento de UV, máscara por cor e resolução), `npm run build`, teste geométrico dos dois arquivos Meshy. A medição de fluidez no Android e o teste visual com texturas reais ficam pendentes.

### v0.5.0-alpha.3 — Máscara portátil e proteção de lentes

- No editor de pintura, use **Proteger farol / lanterna no carro 3D** e toque nos dois faróis, depois nas lanternas. A proteção usa preenchimento por cor conectado e limitado a um raio no atlas; o modo Área do toque protege um círculo UV para recuperar bordas que tenham a cor da carroceria. Repita o toque ou ajuste o raio/tolerância. No atlas, o vermelho mostra pintura e o ciano mostra proteção; use pincel de proteção ou remover proteção para refinar. UVs sobrepostos podem compartilhar pixels; não há segmentação semântica.
- A camada de proteção é independente da máscara adaptativa e permanece ao recalcular a tolerância, escolher outra cor ou usar a pintura integral do material. Ao exportar, a seleção efetiva é a máscara de pintura multiplicada pelo inverso da proteção.
- **Salvar máscara na biblioteca + preparar PNG** salva a seleção, proteção, paleta, tolerância, material e textura de substituição (se houver) no registro local da versão, e disponibiliza um download PNG em escala de cinza (branco = pintar; preto = preservar). A otimização GLB também salva o projeto de pintura. Os rascunhos são associados à versão original e recuperados na próxima abertura no mesmo navegador/origem; não são sincronizados entre domínios. Máscaras de sessões da alpha.2 que não foram salvas não podem ser recuperadas retroativamente.
- **Preparar pacote de pintura para o jogo** gera um novo GLB-base sem aplicar a cor nova e com os ajustes de otimização/rodas/escala atuais, sem sobrescrever a cópia otimizada. O ZIP contém `vehicle-base.glb`, `paint-mask.png` e `paint.json`. O material alvo recebe nome `caroptimizer_paint_target`, e o manifesto registra o UV, transformação exportada, canal vermelha da máscara, referência de luminosidade e cor sugerida. A textura base original continua colorida como o asset de origem; não é uma textura neutra cinza. O PNG usa a resolução da seleção do editor (384/512 px, sem prometer detalhe inexistente). O jogo precisa de suporte para combinar a nova cor e a máscara no material; não se altera o repositório do jogo nesta entrega.
- A correção preserva o material/base original das lentes protegidas durante a pintura; não recria lentes ou luzes 3D independentes e não corrige alterações já existentes na textura original.

Testes: 13 testes unitários, incluindo proteção local, persistência da exclusão ao recalcular a seleção, PNG grayscale lógico, contrato de UV/material e conteúdo ZIP. Build aprovado; testes de geometria Meshy continuam passando. Teste da interface e exportação final com texturas reais no Android ainda pendente.

### v0.5.0-alpha.4 — Reverter pintura

- **Reverter pintura** remove a cor aplicada pelo editor e atualiza a prévia 3D imediatamente, mantendo a máscara, a proteção dos faróis, a textura de substituição e acabamentos escolhidos. Não sobrescreve o GLB otimizado salvo.
- **Desfazer / Refazer** registra até seis ações de pintura nesta sessão (paleta, conta-gotas, tolerância, pincel, proteção e limpeza de seleção). Cada gesto de pincel é uma ação; não há cópia de pixels por movimento. O histórico reinicia ao trocar modelo/material ou textura de origem; a seleção salva na biblioteca permanece recuperável, não o histórico de passos. A prévia 3D pode ser conferida novamente depois de desfazer/refazer.
- **Gerar GLB sem nova pintura** pede confirmação e regenera a cópia otimizada a partir do GLB original, usando as configurações atuais de rodas, escala, malha, textura e acabamento, sem a cor aplicada. O GLB original permanece intacto e a máscara continua no rascunho. A reversão só remove alterações feitas pelo editor a partir da fonte importada; não recupera a pintura anterior de um arquivo já importado com cor incorporada.

Build e testes automatizados aprovados. A interface e exportação no Android físico precisam de confirmação.
