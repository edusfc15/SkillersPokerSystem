import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

/** Rake da casa (Capile) — nunca entra no fechamento */
const HOUSE_PLAYER_ID = BigInt(0);
/** Jogos com este status ainda estão em andamento; os demais são finalizados */
const ACTIVE_STATUS = 'ACTIVE';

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

const recordSelect = {
  id: true,
  gameid: true,
  playerid: true,
  value: true,
  chipstotal: true,
  tip: true,
  createddate: true,
  ispaid: true,
  games: { select: { createddate: true } },
  players: { select: { name: true } },
} as const;

/** Decimal do Prisma (ou number) — convertido com Number() */
type DecimalLike = number | { toString(): string };

interface RecordRow {
  id: bigint;
  gameid: bigint;
  playerid: bigint;
  value: DecimalLike;
  chipstotal: DecimalLike;
  tip: DecimalLike;
  createddate: Date;
  ispaid: boolean;
  games: { createddate: Date };
  players: { name: string };
}

@Injectable()
export class SettlementsService {
  constructor(private readonly prisma: PrismaService) {}

  private toRecord(row: RecordRow): SettlementRecord {
    const value = Number(row.value || 0);
    const chips = Number(row.chipstotal || 0);
    const isBuyIn = value > 0;
    return {
      id: row.id.toString(),
      gameId: row.gameid.toString(),
      gameDate: row.games.createddate.toISOString(),
      type: isBuyIn ? 'BUY_IN' : 'CASH_OUT',
      amount: isBuyIn ? value : chips,
      tip: Number(row.tip || 0),
      createdAt: row.createddate.toISOString(),
      isPaid: row.ispaid,
    };
  }

  /** Registros não pagos de jogos finalizados, agrupados por jogador. */
  async getPending(): Promise<PlayerPendingSettlement[]> {
    const rows = await this.prisma.gamedetails.findMany({
      where: {
        ispaid: false,
        playerid: { not: HOUSE_PLAYER_ID },
        games: { status: { not: ACTIVE_STATUS } },
        OR: [{ value: { gt: 0 } }, { chipstotal: { gt: 0 } }],
      },
      select: recordSelect,
      orderBy: [{ createddate: 'asc' }, { id: 'asc' }],
    });

    const byPlayer = new Map<string, PlayerPendingSettlement>();
    for (const row of rows) {
      const playerId = row.playerid.toString();
      let entry = byPlayer.get(playerId);
      if (!entry) {
        entry = { playerId, playerName: row.players.name, records: [] };
        byPlayer.set(playerId, entry);
      }
      entry.records.push(this.toRecord(row));
    }

    return [...byPlayer.values()].sort((a, b) => a.playerName.localeCompare(b.playerName, 'pt-BR'));
  }

  /** Registros já pagos de um jogador (mais recentes primeiro) — usado na tela de admin. */
  async getPaid(playerId: string, limit = 200): Promise<SettlementRecord[]> {
    if (!/^\d+$/.test(playerId) || BigInt(playerId) === HOUSE_PLAYER_ID) {
      throw new BadRequestException('Invalid player id');
    }
    const rows = await this.prisma.gamedetails.findMany({
      where: {
        ispaid: true,
        playerid: BigInt(playerId),
        OR: [{ value: { gt: 0 } }, { chipstotal: { gt: 0 } }],
      },
      select: recordSelect,
      orderBy: [{ createddate: 'desc' }, { id: 'desc' }],
      take: Math.min(Math.max(limit, 1), 500),
    });
    return rows.map((r) => this.toRecord(r));
  }

  /** Marca registros como pagos. Só afeta registros não pagos de jogos finalizados. */
  async markPaid(recordIds: string[]) {
    const ids = [...new Set(recordIds)].map((id) => BigInt(id));
    const result = await this.prisma.gamedetails.updateMany({
      where: {
        id: { in: ids },
        ispaid: false,
        playerid: { not: HOUSE_PLAYER_ID },
        games: { status: { not: ACTIVE_STATUS } },
      },
      data: { ispaid: true, lastmodifieddate: new Date() },
    });
    return { requested: ids.length, updated: result.count };
  }

  /** Volta registros pagos para não pago (somente admin). */
  async markUnpaid(recordIds: string[]) {
    const ids = [...new Set(recordIds)].map((id) => BigInt(id));
    const result = await this.prisma.gamedetails.updateMany({
      where: {
        id: { in: ids },
        ispaid: true,
        playerid: { not: HOUSE_PLAYER_ID },
      },
      data: { ispaid: false, lastmodifieddate: new Date() },
    });
    return { requested: ids.length, updated: result.count };
  }
}
