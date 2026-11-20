import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CroutonApiModule } from '@ghentcdh/crouton-api';
import { resolve } from 'node:path';

import { EvwritController } from './evwrit/evwrit.controller';
import { DeleteGuardInterceptor } from './shared/delete-guard.interceptor';
import { ScopeSubresourceSchemasInterceptor } from './shared/scope-subresource-schemas.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    CroutonApiModule.forResourceDir(
      resolve(__dirname, 'resources'),
      resolve(__dirname, 'data-sources'),
      // title comes from crouton.json; crouton.enums.json is found by walking up from the resources dir
      { baseUrl: '' },
    ),
  ],
  controllers: [EvwritController],
  providers: [
    // nested sub-resource forms: scope the child's own sub-tables to the child (CROUTON-ISSUES #29)
    { provide: APP_INTERCEPTOR, useClass: ScopeSubresourceSchemasInterceptor },
    // refuse deletes of records that are still referenced (409 instead of a 500 / dangling ids; task 10.5)
    { provide: APP_INTERCEPTOR, useClass: DeleteGuardInterceptor },
  ],
})
export class AppModule {}
