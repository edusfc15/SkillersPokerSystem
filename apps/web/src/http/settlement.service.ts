import { apiClient, extractApiError } from './api-client';

export interface SettlementRecord {
  id: string;
  gameId: string;
  gameDate: string;
  type: 'BUY_IN' | 'CASH_OUT';
  /** Buy-in: valor pago pelo jogador (inclui gorjeta). Cashout: valor recebido pelo jogador. */
  amount: number;
  tip: number;
  createdAt: string;
  isPaid: boolean;
}

export interface PlayerPendingSettlement {
  playerId: string;
  playerName: string;
  records: SettlementRecord[];
}

export interface SettlementUpdateResult {
  requested: number;
  updated: number;
}

async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new Error(await extractApiError(error));
  }
}

export const settlementHttpService = {
  /** Registros não pagos de jogos finalizados, agrupados por jogador */
  getPending: () => call(() => apiClient.get('settlements/pending').json<PlayerPendingSettlement[]>()),

  /** Registros já pagos de um jogador (admin) */
  getPaid: (playerId: string) =>
    call(() => apiClient.get('settlements/paid', { searchParams: { playerId } }).json<SettlementRecord[]>()),

  /** Fechamento: marca registros como pagos */
  markPaid: (recordIds: string[]) =>
    call(() => apiClient.post('settlements/pay', { json: { recordIds } }).json<SettlementUpdateResult>()),

  /** Admin: volta registros para não pago */
  markUnpaid: (recordIds: string[]) =>
    call(() => apiClient.post('settlements/unpay', { json: { recordIds } }).json<SettlementUpdateResult>()),
};

/**
 * Saldo do ponto de vista do jogador: positivo = clube paga ao jogador; negativo = jogador paga ao clube.
 * Buy-in não pago = jogador deve; cashout não pago = clube deve.
 */
export function settlementBalance(records: SettlementRecord[]) {
  let buyIns = 0;
  let cashouts = 0;
  for (const r of records) {
    if (r.type === 'BUY_IN') buyIns += r.amount;
    else cashouts += r.amount;
  }
  return { buyIns, cashouts, balance: cashouts - buyIns };
}
