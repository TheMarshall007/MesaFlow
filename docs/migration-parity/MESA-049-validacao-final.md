# MESA-049 — validação final da migração React

**Resultado técnico: aprovado com limitações documentadas.** A aprovação cobre os testes funcionais automatizados e o build. Não encerra a migração: falta a validação humana, conforme o critério de aceite.

## Execuções

Em 2026-12-26, no checkout isolado:

```text
node --test --test-concurrency=1 test/features/qa-final-parity.test.mjs test/features/react-portal.test.mjs
6 testes passaram; 0 falharam.

npm.cmd run build
Vite 8.4.6: 71 módulos transformados; build concluído.
```

A suíte final agrega cenários já existentes e os executa serialmente em processo isolado:

```text
node --test --test-concurrency=1 test/features/qa-customer-parity.test.mjs test/features/qa-staff-parity.test.mjs test/features/qa-entry-parity.test.mjs test/features/react-portal.test.mjs test/features/react-service-parity.test.mjs test/features/react-kitchen-page.test.mjs test/features/react-table-operations.test.mjs test/features/react-promotions.test.mjs test/features/react-team-management-parity.test.mjs test/features/settings-react-parity.test.mjs test/features/qa-browser-parity.test.mjs
35 testes passaram; 0 falharam.
```

## Cobertura observada

- **Cliente/pedido:** opções, estimativa e recuperação de falha, observação, envio, chamado e atualização SSE; links QR e prioridade de rotas.
- **Atendimento:** chegadas, chamados, pedidos recentes, permissões e lançamento de pedido.
- **Cozinha:** preparo, agrupamento/lote e restrição de ações por permissão.
- **Fechamento:** revisão de pedido pendente e confirmação de encerramento.
- **Promoções:** elegibilidade de produtos, preço/benefício, programação, pausa e reativação.
- **Gestão/configurações:** equipe, cargos, permissões efetivas, convites, identidade, QR, cartões e agrupamento.
- **Banco isolado:** testes de login, convite, vínculo de dispositivo, estado por perfil e ações negadas iniciam servidor com SQLite temporário novo para gerente, garçom e cozinha em cada cenário de perfil.

Os fluxos de interface usam fixtures e respostas simuladas para pedidos, atendimento, cozinha, fechamento, promoções e telas de gestão. Portanto, sua aprovação funcional é de contrato/UI; não equivale a uma jornada E2E completa desses fluxos contra banco persistente. O banco isolado comprova especificamente sessões e permissões dos três perfis.

## Diferenças residuais e bloqueios

- A comparação visual completa de MESA-048 continua **bloqueada**: a sessão não disponibilizou a interface DevTools do navegador. Nenhuma paridade visual integral foi aprovada. Ver [MESA-048](MESA-048-comparacao-visual.md).
- A evidência automatizada de entrada confirma cabeçalho da landing em desktop/celular, abertura de credenciais somente após ação e mensagens distintas para QR de mesa/cartão inválidos.
- Câmera e upload real permanecem sem certificação.
- Não houve validação visual de jornadas autenticadas completas. A referência legada de gestão também tem o erro `orderRows is not a function` descrito no relatório de QA; o legado foi preservado.
- Falta revisão e aceite humano. Até lá, a migração não está concluída.

## Estado

Aceite técnico registrado para o escopo automatizado, com as limitações acima. Aguardar validação humana. Nenhum push, deploy ou integração automática foi realizado.
