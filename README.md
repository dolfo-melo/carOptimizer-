# carOptimizer — Aramar Vehicle Lab v0.1.0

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
