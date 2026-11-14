import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { ZodValidationPipe } from '../common/pipes';
import { SettlementsService } from './settlements.service';
import { settlementRecordIdsSchema, type SettlementRecordIdsDto } from './settlements.dto';

@Controller('settlements')
@UseGuards(JwtAuthGuard, AdminGuard)
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  /** Registros não pagos de jogos finalizados, agrupados por jogador */
  @Get('pending')
  getPending() {
    return this.settlementsService.getPending();
  }

  /** Registros já pagos de um jogador (tela de admin) */
  @Get('paid')
  getPaid(@Query('playerId') playerId: string, @Query('limit') limit?: string) {
    return this.settlementsService.getPaid(playerId, limit ? Number.parseInt(limit, 10) || 200 : 200);
  }

  /** Fechamento: marca registros como pagos (definitivo nesta tela) */
  @Post('pay')
  markPaid(@Body(new ZodValidationPipe(settlementRecordIdsSchema)) dto: SettlementRecordIdsDto) {
    return this.settlementsService.markPaid(dto.recordIds);
  }

  /** Admin: volta registros para não pago */
  @Post('unpay')
  markUnpaid(@Body(new ZodValidationPipe(settlementRecordIdsSchema)) dto: SettlementRecordIdsDto) {
    return this.settlementsService.markUnpaid(dto.recordIds);
  }
}
