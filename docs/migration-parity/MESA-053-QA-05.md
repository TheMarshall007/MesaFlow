# MESA-053 · QA-05 e seletores de configurações

Data: 2026-12-26  
Executor: Codex  
Commit: não criado (conforme instrução)

## Escopo aplicado

- O botão **Configurar QR** permanece no cabeçalho do cartão da mesa. O estilo agora preserva a largura do texto, evita quebra em desktop e permite quebra controlada em tela estreita.
- O seletor **Adicionar regra para** e seu botão passam a ocupar linhas legíveis em viewport estreito e mantêm alinhamento pelo limite inferior em telas maiores.
- Os controles têm foco visível dourado. A interação do botão de QR foi adicionada à suíte direcionada.

## Evidência e classificação

- QA-05: falha original **reproduzida visualmente** na auditoria, conforme `QA MesaFlow 2026-12-26 auditoria visual.md`. Captura de referência indicada pela auditoria: `C:/Projetos/MesaFlow/MesaFlow-QA/docs/migration-parity/evidence/QA-20261226/react-1440x900-equipe-tables.png`.
- O checkout isolado não contém essa pasta de capturas, portanto não há captura pós-correção disponível neste registro.
- A quebra do seletor em 390 px era uma hipótese de risco inferida da linha flex sem quebra; não foi registrada como falha visual reproduzida.

## Passos e resultado

1. Renderizar a tela Mesas e comandas com permissão de configurações e localizar **Configurar QR da mesa 1**.
2. Dar foco ao botão e ativá-lo. **Passou no teste DOM**: o foco chega ao botão e a ação de abrir configurações é chamada uma vez.
3. Executar a suíte direcionada com concorrência 1 (comando abaixo). **Passou**: 2 testes, 0 falhas.
4. Verificar manualmente a leitura, o foco e o clique em 1440×900 e 390×844. **Pendente**: o teste jsdom não mede layout/pixels; não afirmar validação visual nessas dimensões sem captura real.

## Teste

```text
node --test --test-concurrency=1 test/features/react-table-operations.test.mjs
```
