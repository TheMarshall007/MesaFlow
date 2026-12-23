# Contrato dos assets cinematográficos

O manifesto inicial fica em `asset-manifest.js`. Ele reserva quatro combinações independentes: QR fixo na mesa ou cartão, cada uma em enquadramento desktop e mobile. Uma variante sem arquivo deve continuar marcada como `pending`, com `video` e `poster` iguais a `null`.

## Entrega dos arquivos

- Vídeo MP4 com H.264 e áudio removido, otimizado para reprodução inline; entregar também WebM quando disponível.
- Poster JPEG ou WebP com a mesma proporção do vídeo. Alvo de até 2 MB para o poster e até 12 MB por vídeo.
- Desktop: 1920 × 1080, 16:9. Mobile: 1080 × 1920, 9:16. Não entregar uma composição que precise ser esticada para caber.
- Duração recomendada: 8 a 12 segundos. Movimento humano natural deve ficar pré-renderizado no vídeo; a timeline controla o enquadramento e a entrada do cardápio.
- Reservar áreas limpas ao redor da tela e manter o smartphone visível, em orientação estável, entre os frames de transição. A interface que aparecer no aparelho será renderizada pelo MesaFlow.
- Exportar sem texto, QR legível, logotipo ou interface inventada sobre a tela do aparelho. A marca e o cardápio são sobrepostos pelo site.

## Metadados

`frame.width` e `frame.height` descrevem o arquivo original. `phone.aspectRatio` é largura dividida pela altura do aparelho. `start` e `end` são caixas normalizadas do aparelho no frame, cada valor entre 0 e 1; origem no canto superior esquerdo. `screen` é a caixa da tela como fração da caixa do aparelho e não do frame. `transition.start` e `transition.end` são os pontos de 0 a 1 da timeline em que a tela HTML começa a aparecer e termina de assumir a composição.

O HTML ocupa a mesma caixa do aparelho. A camada da tela aplica `screen` por dentro dessa caixa e começa sua transição antes da carcaça HTML. Isso deixa o vídeo visível enquanto o cardápio real do MesaFlow se sobrepõe à tela, antes da troca completa pelo smartphone demonstrativo.

Cada variante pode ser publicada isoladamente: preencher `video`, `poster` e `status: 'ready'` somente para o asset aprovado. As outras variantes podem seguir pendentes e continuam usando o placeholder neutro.
