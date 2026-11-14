import { Module } from '@nestjs/common';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';
import { PrismaService } from '../prisma.service';
import { AdminGuard } from '../auth/guards/admin.guard';

@Module({
  controllers: [SettlementsController],
  providers: [SettlementsService, PrismaService, AdminGuard],
})
export class SettlementsModule {}
