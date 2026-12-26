# MesaFlow

Protótipo web local para comandas e operação de restaurantes de sushi. O piloto inclui pedidos à la carte e festival, QR fixo por mesa com acesso privado por comanda, fila da cozinha, chamadas, marca, cardápio e promoções.

## Requisitos e execução

- Node.js 24 or newer (native `node:sqlite`). Install dependencies with `npm.cmd install`; `sharp` processes photo uploads and `busboy` parses multipart forms.
- Na pasta `MesaFlow-App`, execute `npm.cmd start` no PowerShell ou `npm run start` em outro shell. Desenvolvimento com reinício automático: `npm.cmd run dev`.
- O frontend é React. Para desenvolver, rode o backend com `npm.cmd run dev` e, em outro terminal, `npm.cmd run dev:react`; abra `http://127.0.0.1:5173/`. `npm.cmd start` e `npm.cmd test` compilam o bundle React automaticamente. A interface HTML anterior está preservada na branch `backup/mesaflow-legado-pre-react`.
- Abra `http://127.0.0.1:4173`. Cliente de demonstração: escolha uma das opções na tela inicial ou escaneie o QR fixo de uma mesa no painel de equipe.
- Perfis de demonstração: `gerente`, `garcom`, `cozinha`; PIN `1234`.
- Configuração opcional: `PORT`, `HOST`, `PUBLIC_BASE_URL` e `MESAFLOW_DB`. Por padrão, o servidor liga apenas em `127.0.0.1` e grava o banco ignorado em `data/mesaflow.sqlite`.
- Teste do QR no celular via VS Code: inicie o servidor e, na aba **Ports**, encaminhe a porta `4173` e mude a visibilidade para **Public**. Copie o endereço encaminhado, pare o servidor, defina `$env:PUBLIC_BASE_URL='https://ENDERECO-ENCAMINHADO'` no PowerShell e inicie novamente com `npm.cmd start`. Abra o painel da equipe, escaneie o QR da mesa no celular e encerre o encaminhamento após testar; a URL pública dá acesso à demonstração a qualquer pessoa com o endereço.

## Abrir QRs em um celular pela rede local

O padrao `127.0.0.1` funciona somente no proprio computador. Para usar um celular na mesma rede, obtenha o IPv4 do computador com `ipconfig` e inicie o servidor vinculado a esse endereco. Atualize o exemplo se o IPv4 mudar:

```powershell
$env:HOST='192.168.15.4'
$env:PORT='4174'
$env:PUBLIC_BASE_URL='http://192.168.15.4:4174'
npm.cmd start
```

Abra o painel da gerencia pela mesma origem LAN e use **Ver QR** para obter o SVG. QRs que ja codificam `127.0.0.1` precisam ser gerados novamente para atualizar o endereco; o token estavel do cartao nao muda. O celular precisa estar na mesma rede local. No HTTP da rede local, **Fotografar QR do cartao** abre a camera do celular e le a imagem capturada; a leitura ao vivo continua disponivel em HTTPS.

## Acesso da equipe

O servidor gera um token aleatório e o guarda em um cookie HttpOnly. O banco armazena seu hash. O rótulo do navegador e sistema operacional é gerado automaticamente para identificação na gerência e não autentica o usuário. A conta de gerente pode entrar em um navegador novo com suas credenciais. Para os demais perfis já cadastrados, um navegador novo exige convite da gerência. O token identifica o perfil do navegador, sem impressão digital do hardware. Para produção, use HTTPS e revise a política de sessões.

## Fluxos disponíveis

- Cliente abre cardápio sem conta pelo QR da mesa. O primeiro acesso cria uma comanda vazia e os próximos escaneamentos entram na mesma comanda ativa, sem código manual. Pode pedir festival, enviar pedidos, acompanhar o total estimado e chamar atendimento.
- Garçom consulta a fila de chegadas iniciadas pelo QR, lança pedidos, corrige por cancelamento e fecha comandas. Ao reabrir, o sistema troca o token antigo; o QR fixo passa a apontar para a sessão ativa. Festival é cobrado por pessoa.
- No histórico, “Ver comanda” serve para consultar pedidos e horários sem reabrir. Reabrir fica reservado a correções excepcionais; isso invalida o acesso antigo e exige o novo código mostrado à equipe, para não conectar clientes que escaneiem o QR fixo por engano.
- Gerente configura produtos, marca, mesas, equipe e promoções por horário, data e dias da semana. Promoções podem ser pausadas/reativadas.
- Cardápio inicial traz fotos ilustrativas locais; o gerente pode substituir cada imagem por JPEG, PNG ou WebP (até 8 MB). O sistema converte uploads para WebP. Fontes e créditos das imagens estão em `public/images/products/PHOTO_CREDITS.md`.
- Para adicionar outro restaurante no banco local, rode `node scripts/provision-restaurant.mjs` e siga as perguntas. O comando cria a gerência inicial, oito mesas e categorias; o PIN inicial é gerado uma vez e impresso no terminal.
- Cozinha atualiza pedidos de novo para preparando, pronto e entregue. Chamadas aparecem em fila compartilhada, podem ser assumidas e concluídas.
- Benefício de festival multiplica por participantes registrados na comanda; unidades elegíveis grátis são aplicadas antes de cobrar ou bloquear excedentes conforme a regra do produto.

## Limites deste checkpoint

Este é um protótipo local de piloto, não uma instalação de produção. A CLI permite provisionar novos restaurantes no mesmo banco, mas ainda falta uma implantação online gerenciada com isolamento, TLS, backups, retenção e operação monitorada. O PIN `1234` e os dados do Koi Sushi são apenas demonstração. Antes de expor o serviço à internet, desativar/substituir as contas demo, revisar sessão/cookies e completar uma revisão de segurança. O servidor local não fornece disponibilidade remota quando o computador está desligado. Pagamento/POS, notificações push e mapa visual do salão não fazem parte do piloto.

## Verificação

`npm.cmd test` runs integration checks with a temporary SQLite database: customer and staff access, product photos, festival benefits, kitchen updates and service calls.
