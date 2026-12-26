# MESA-048 — comparação visual automatizada

**Estado: BLOQUEADO.** Serviço não iniciou: http://127.0.0.1:9222/json/version

Chrome e Edge estão instalados, mas a sessão do navegador não disponibilizou a interface DevTools para controle. A automação precisa de uma sessão Chrome/Edge com porta DevTools acessível. Nenhuma captura foi feita e nenhuma paridade visual foi aprovada. Referência histórica esperada: commit `1554152`; câmera e upload real também permanecem sem certificação.

O teste de contrato pode ser executado sem navegador. Para repetir em outra sessão, use `CHROME_PATH` ou `EDGE_PATH`; se a comparação histórica estiver exportada, defina `MESAFLOW_LEGACY_PUBLIC` para o diretório `public/` dessa exportação.
