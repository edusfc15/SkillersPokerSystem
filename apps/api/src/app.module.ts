import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { GamesModule } from './games/games.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { SettlementsModule } from './settlements/settlements.module';
import { PrismaService } from './prisma.service';
import { AdminGuard } from './auth/guards/admin.guard';
import { GlobalExceptionFilter } from './common/filters';
import { BigIntSerializerInterceptor } from './common/interceptors';

@Module({
  imports: [AuthModule, GamesModule, AnalyticsModule, SettlementsModule],
  controllers: [AppController],
  providers: [
    AppService,
    PrismaService,
    AdminGuard,
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: BigIntSerializerInterceptor,
    },
  ],
})
export class AppModule {}
