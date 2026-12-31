# carOptimizer — v0.4 alpha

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

A simplificação usa meshoptimizer, preserva grupos de materiais, UVs e atributos relevantes, e não aplica pintura, tunagem ou sombreamento low-poly artificial. A qualidade Alta protege bordas. A meta de triângulos pode não ser atingida se a malha exigir maior preservação. A geometria e a aparência podem mudar com reduções agressivas; confira visualmente antes de integrar ao jogo. O exportador pode reempacotar materiais e texturas. O original é mantido byte a byte.

A visualização é normalizada apenas para comparação; não altera a escala ou a orientação do GLB exportado. A referência atual do jogo reproduz a implementação existente do catálogo e seus modelos. Ela não é um gerador de modelos novos.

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
