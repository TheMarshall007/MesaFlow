# MesaFlow

Protótipo web local para comandas e operação de restaurantes de sushi. O piloto inclui pedidos à la carte e festival, QR por comanda, fila da cozinha, chamadas, marca, cardápio e promoções.

## Requisitos e execução

- Node.js 24 or newer (native `node:sqlite`). Install dependencies with `npm.cmd install`; `sharp` processes photo uploads and `busboy` parses multipart forms.
- Na pasta `MesaFlow-App`, execute `npm.cmd start` no PowerShell ou `npm run start` em outro shell. Desenvolvimento com reinício automático: `npm.cmd run dev`.
- Abra `http://127.0.0.1:4173`. Cliente de exemplo: `http://127.0.0.1:4173/?restaurant=koi-sushi&tab=KOI-101`.
- Perfis de demonstração: `gerente`, `garcom`, `cozinha`; PIN `1234`.
- Configuração opcional: `PORT`, `HOST` e `MESAFLOW_DB`. Por padrão, o servidor liga apenas em `127.0.0.1` e grava o banco ignorado em `data/mesaflow.sqlite`.

## Fluxos disponíveis

- Cliente abre cardápio sem conta, pede itens com opções/observações, acompanha estados e total estimado, vê promoções e chama atendimento.
- Garçom abre várias comandas por mesa, copia o link do QR, lança pedido, corrige por cancelamento e fecha a comanda. Festival é cobrado por pessoa.
- Gerente configura produtos, marca, mesas, equipe e promoções por horário, data e dias da semana. Promoções podem ser pausadas/reativadas.
- Cardápio inicial traz fotos ilustrativas locais; o gerente pode substituir cada imagem por JPEG, PNG ou WebP (até 8 MB). O sistema converte uploads para WebP. Fontes e créditos das imagens estão em `public/images/products/PHOTO_CREDITS.md`.
- Para adicionar outro restaurante no banco local, rode `node scripts/provision-restaurant.mjs` e siga as perguntas. O comando cria a gerência inicial, oito mesas e categorias; o PIN inicial é gerado uma vez e impresso no terminal.
- Cozinha atualiza pedidos de novo para preparando, pronto e entregue. Chamadas aparecem em fila compartilhada, podem ser assumidas e concluídas.
- Benefício de festival multiplica por participantes registrados na comanda; unidades elegíveis grátis são aplicadas antes de cobrar ou bloquear excedentes conforme a regra do produto.

## Limites deste checkpoint

Este é um protótipo local de piloto, não uma instalação de produção. A CLI permite provisionar novos restaurantes no mesmo banco, mas ainda falta uma implantação online gerenciada com isolamento, TLS, backups, retenção e operação monitorada. O PIN `1234` e os dados do Koi Sushi são apenas demonstração. Antes de expor o serviço à internet, desativar/substituir as contas demo, revisar sessão/cookies e completar uma revisão de segurança. O servidor local não fornece disponibilidade remota quando o computador está desligado. Pagamento/POS, notificações push e mapa visual do salão não fazem parte do piloto.

## Verificação

`npm.cmd test` runs integration checks with a temporary SQLite database: customer and staff access, product photos, festival benefits, kitchen updates and service calls.
