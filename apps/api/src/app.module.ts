import { DynamicModule, Global, Module } from '@nestjs/common';
import { ENV, Env } from './config/env';
import { HealthModule } from './health/health.module';

@Global()
@Module({})
class ConfigModule {
  static forRoot(env: Env): DynamicModule {
    return { module: ConfigModule, providers: [{ provide: ENV, useValue: env }], exports: [ENV] };
  }
}

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return { module: AppModule, imports: [ConfigModule.forRoot(env), HealthModule] };
  }
}
