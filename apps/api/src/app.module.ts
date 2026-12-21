import { DynamicModule, Global, Module } from '@nestjs/common';
import { ENV, Env } from './config/env';
import { CommonModule } from './common/common.module';
import { SecurityModule } from './common/security/security.module';
import { HealthModule } from './health/health.module';
import { BookingModule, PROCESS_ROLE, ProcessRole } from './modules/booking/booking.module';
import { AdminModule } from './modules/admin/admin.module';
import { IdentityModule } from './modules/identity/identity.module';
import { SearchModule } from './modules/search/search.module';
import { StoreModule } from './modules/store/store.module';

@Global()
@Module({})
class ConfigModule {
  static forRoot(env: Env, role: ProcessRole): DynamicModule {
    return {
      module: ConfigModule,
      providers: [
        { provide: ENV, useValue: env },
        { provide: PROCESS_ROLE, useValue: role },
      ],
      exports: [ENV, PROCESS_ROLE],
    };
  }
}

@Module({})
export class AppModule {
  static forRoot(env: Env, role: ProcessRole = 'api'): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(env, role),
        CommonModule,
        SecurityModule,
        StoreModule,
        HealthModule,
        SearchModule,
        IdentityModule,
        BookingModule.forRoot(env, role),
        AdminModule,
      ],
    };
  }
}
