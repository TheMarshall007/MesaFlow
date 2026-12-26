# MESA-047 — sessões e operação por perfil

## Resultado

O estado da equipe agora omite a lista de mesas para perfis sem `viewOpenTabs` ou `manageTables`. A API já restringia comandas, pedidos, chamados, chegadas e ações por permissões; o filtro de mesas do endpoint usado por garçom/cozinha ainda expunha dados fora do escopo.

## Evidências de teste

Executado em 2026-12-26:

```text
node --test --test-concurrency=1 test/features/qa-staff-parity.test.mjs test/features/team-shell-parity.test.mjs
6 testes passaram; 0 falharam.
```

`qa-staff-parity.test.mjs` inicia um servidor com banco SQLite temporário novo para cada perfil. Cobre login negado, convite e ativação, convite expirado, dispositivo vinculado, segundo dispositivo negado, payload de estado por perfil, acesso de gestão e ações de pedido/chamado negadas à cozinha. `team-shell-parity.test.mjs` valida áreas visíveis, destino inicial, acesso negado e falha controlada de sessão 401.

## Limitação da referência

O legado de referência apresentou `orderRows is not a function` após o login da gerente, conforme QA de 2026-12-26. O legado permaneceu intocado; esse erro limita a comparação visual autenticada. A validação automatizada desta tarefa cobriu a API real e as regras de navegação React em testes Node, não uma sessão visual automatizada em navegador.

Os fluxos completos de câmera e upload real também continuam fora desta evidência, conforme o relatório de QA.
