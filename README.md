# carOptimizer — Aramar Vehicle Lab v0.3.0-alpha.1

Ferramenta independente para preparar veículos estáticos para Costa de Aramar. Nada é enviado para servidores; o processamento ocorre no navegador.

## Uso
1. Abra `dist/index.html` em navegador moderno com WebGL 2 e WebAssembly. O arquivo é autossuficiente, inclusive offline.
2. No **Gerador**, configure uma carroceria original hatch, sedã ou esportiva, pintura, textura opcional, rodas e tunagem. Arraste ou use o gesto de pinça o visualizador e exporte o GLB.
3. Em **Otimizador GLB**, importe um modelo estático GLB 2 com recursos embutidos. Defina o percentual-alvo de triângulos, tolerância de erro e limite de resolução das texturas. Compare Original/Otimizado e exporte.
4. Para tunagem em um modelo importado, informe o eixo que aponta para a frente e aplique as peças. A instalação é estimada pela caixa delimitadora; confira o resultado.

## Desenvolvimento
- Node.js 20+ e npm.
- `npm ci`
- `npm run build`
- A compilação gera `dist/index.html` (arquivo estático, sem backend ou CDN).
- Para hospedar, importe este repositório na Vercel. A configuração usa `npm run build` e publica `dist/`. Também é possível servir a pasta com qualquer servidor estático.
- `shell.html`: interface e estilos; `app.js`: Three.js, geração paramétrica e processamento GLB; `build.mjs`: empacotamento via esbuild.

## Restrições do MVP
- Não gera modelos por IA a partir de imagens; gera malhas paramétricas originais. Referências servem para guiar a estética.
- GLB estático: não suporta Draco/KTX2, animações, skins ou morph targets; não há editor UV avançado, colisores, rig de suspensão, LOD automático ou remeshing completo.
- Simplificação Meshoptimizer por primitiva, com peso de normal/UV; porcentagem-alvo não garantida. Modelos já simples podem reduzir pouco. A otimização de textura diminui as dimensões, não necessariamente o tamanho final do arquivo GLB.
- A textura da carroceria gerada usa projeção planar básica. Acabamentos e neon são materiais/peças visuais.
- O kit importado assume Y para cima e estima o posicionamento pela caixa delimitadora. Não separa peças originais, não cria pivôs de rodas em importações.
- Modelos gerados usam metros, Y para cima, frente +Z e grupos de rodas nomeados. Adapte a física e os eixos à engine.
- Validação: testado em Chromium (geração/exportação/importação/otimização/tunagem/reexportação; textura 1024x512 para 256x128; layout 390 px sem rolagem horizontal). Ainda não testado em um celular real ou com seus arquivos Meshy.

## Nova aba: Carros & imagem (alpha)
- 40 veículos do catálogo atual do Costa de Aramar, por fabricante. `game/` é uma cópia do código do jogo (não uma sincronização automática), com a opção de substituir um blueprint no construtor local.
- Selecione uma base, informe as dimensões, importe uma fotografia e marque os dois cantos opostos que delimitam o carro do teto ao chão. Use uma vista lateral, com a frente correta; arraste os pontos verdes e azuis. O modo captura de cor lê pixels diretamente da imagem. A foto não sai do dispositivo.
- O perfil altera a malha real do gerador do jogo. Partes escondidas e largura vêm do veículo base, não são inferidas por IA. O modo tráfego usa a variante leve existente no jogo; jogador usa o modo detalhado. Nome do projeto pode ser alterado para experimentos com veículos adicionais.
- Exportação GLB e JSON `caroptimizer.blueprint.v1` (id de base, dimensões, perfis normalizados, configuração e nível de detalhe). A importação automática do JSON no jogo não foi implementada.
- Benchmark de 1/5/10/20 cópias na mesma cena, mede FPS médio aproximado, tempo de quadro, draw calls e triângulos renderizados. Não simula a física, o mapa, IA ou a carga total de Costa de Aramar; não substitui teste de APK em celular real.
- Validação v0.2: Chromium com viewport 390 px; catálogo com 40 modelos, importação de imagem, edição de contorno e captura de cor, JSON, GLB/reimportação, benchmark de cinco veículos e navegação entre modos. O jogo Costa de Aramar não foi alterado.

## v0.3 — estilo Aramar e editor de perfis revisado
- Selecione um dos 40 veículos do jogo e alterne Original/Aramar Low Poly. O modo facetado cria malhas com cantos poligonais, vidro embutido, molduras de cabine, bordas de teto e detalhes; troca o acabamento, rodas e iluminação do visualizador. Alguns perfis especiais com mais de quatro pontos na cabine conservam a geometria original da cabine.
- O editor fica abaixo da prévia e pode ser expandido. Importe a lateral e marque Dianteira, Traseira, Teto e Chão. A orientação é inferida das duas extremidades. Selecione Carroceria/Cabine/Ambos, arraste pontos, use as setas de ajuste fino, desfazer, zoom ou arraste o fundo. Imagens da dianteira/traseira são referências visuais adicionais, não reconstrução automática.
- A exportação mantém o GLB e acrescenta a propriedade `visualStyle` ao blueprint JSON. A conversão acontece no carOptimizer; o repositório Costa de Aramar não foi alterado.
- Validação: geração dos 40 modelos sem erros, comparação Original/Facetado, marcação, ajuste de perfil, zoom, referências adicionais, benchmark, exportação/reimportação de GLB, layout 390 px. Não foi medido em APK/dispositivo real.
