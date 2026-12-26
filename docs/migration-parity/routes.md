# Paridade de entradas e navegação

## Correções

- O link legado `/?restaurant=:slug&tab=:token` agora redireciona no servidor para `/r/:slug/mesa/:token`; os valores são codificados no destino.
- O resolvedor React mantém `restaurant` como fallback de slug e `tab` como fallback de comanda. Entradas de mesa fixa e cartão têm prioridade sobre `tab`, como no portal legado.
- Convites (`invite`) são reconhecidos em qualquer rota. O slug da rota tem prioridade sobre `restaurant`, e a query fornece o slug quando o acesso começa na raiz.
- Segmentos codificados de slug e token são decodificados uma vez pelo resolvedor. A página de convite abre diretamente com o token resolvido.
- O fallback da equipe sem permissões de seção mantém a visão geral legada. A rota de gestão segue restrita a `manageTeam`; cozinha sem `viewOpenTabs` segue diretamente para a fila.

## Regressões cobertas

`test/features/react-portal.test.mjs` cobre entradas diretas de landing, cliente, mesa fixa, cartão, equipe, gestão e convite; query legado; slug/token codificados; prioridade entre parâmetros e fallback/permissões.

`test/features/navigation-routes.test.mjs` inicia o servidor com banco temporário e confirma o redirect legado, o destino codificado e o carregamento direto da rota React.

Comandos focados: `node --test test/features/react-portal.test.mjs test/features/navigation-routes.test.mjs` e `npm.cmd run build`.
