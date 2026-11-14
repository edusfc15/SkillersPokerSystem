-- Fechamento de registros (marcar como pago)
-- Até aqui todo buy-in/cashout era gravado com ispaid = true, sem significado real.
-- A partir de agora registros nascem como não pagos e são quitados pela tela de Fechamento.
-- Registros de 2025 em diante voltam para "não pago" para entrar no fechamento;
-- registros anteriores a 2025 permanecem como estão.
-- O rake da casa (Capile, playerid = 0) não entra no fechamento e não é alterado.
UPDATE "gamedetails"
SET "ispaid" = false
WHERE "createddate" >= TIMESTAMPTZ '2025-01-01 00:00:00-03'
  AND "playerid" <> 0;
