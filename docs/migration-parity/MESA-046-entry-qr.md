# MESA-046 — entrada e QR

## Escopo validado

Landing, acesso da equipe e erro de QR foram revisados contra as capturas QA de 26/12/2026. A landing e a navegação de entrada são verificadas em 1440×900 e 390×844; os testes de QR verificam separadamente mesa e cartão.

## Ajustes

- Landing React agora inclui o cabeçalho MesaFlow, o estado “Mesa digital” e a navegação para Equipe, alinhados ao legado.
- Entrada da equipe mantém o aviso de acesso protegido e abre credenciais somente após “Entrar na equipe”. O diálogo inclui fechamento e preserva o campo de identificação do dispositivo.
- Erro de QR identifica “mesa” ou “cartão”, oferece retorno à landing e exibe mensagens controladas para respostas 404 e falhas inesperadas. O token recebido na URL não é incluído em texto ou destino de retorno.

## Diferenças intencionais

- No React, o formulário da equipe é um diálogo acessível da própria tela; no legado, o navegador abre o diálogo nativo `<dialog>`. O momento de abertura e os campos continuam equivalentes.
- O React mantém identificação do dispositivo no login para atender o fluxo de sessão migrado.
- Testes jsdom verificam estrutura e interação nos dois tamanhos de viewport; eles não substituem captura visual em navegador. As capturas de referência preservadas pelo QA seguem sendo a evidência visual de comparação.

## Evidências e validação

Referências preservadas: `QA MesaFlow 2026-12-26 evidencias/legacy-1440-_r_koi-sushi.png`, `legacy-390-_r_koi-sushi.png`, `legacy-1440-_r_koi-sushi_equipe.png`, `legacy-1440-_r_koi-sushi_mesa-fixa_invalid.png`, `legacy-1440-_r_koi-sushi_cartao_invalid.png` e as respectivas capturas React indicadas no relatório QA.

Teste definido para a tarefa: `node --test --test-concurrency=1 test/features/qa-entry-parity.test.mjs test/features/react-qr-entry.test.mjs`.
