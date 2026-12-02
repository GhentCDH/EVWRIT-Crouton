import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CroutonApiModule } from '@ghentcdh/crouton-api';
import { resolve } from 'node:path';

import { EvwritController } from './evwrit/evwrit.controller';
import { DeleteGuardInterceptor } from './shared/delete-guard.interceptor';
import { ScopeSubresourceSchemasInterceptor } from './shared/scope-subresource-schemas.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    // Per-IP rate limit (requests per minute; crouton 0.2.0 scaffold). Tune with RATE_LIMIT_PER_MINUTE.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.RATE_LIMIT_PER_MINUTE) || 600 }]),
    CroutonApiModule.forResourceDir(
      resolve(__dirname, 'resources'),
      resolve(__dirname, 'data-sources'),
      // title comes from crouton.json; crouton.enums.json is found by walking up from the resources dir
      { baseUrl: '' },
    ),
  ],
  controllers: [EvwritController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // nested sub-resource forms: scope the child's own sub-tables to the child (CROUTON-ISSUES #29)
    { provide: APP_INTERCEPTOR, useClass: ScopeSubresourceSchemasInterceptor },
    // refuse deletes of records that are still referenced (409 instead of a 500 / dangling ids; task 10.5)
    { provide: APP_INTERCEPTOR, useClass: DeleteGuardInterceptor },
  ],
})
export class AppModule {}
