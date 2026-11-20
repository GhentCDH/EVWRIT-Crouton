import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { applyResourceTagDescriptions } from '@ghentcdh/crouton-api';

import { AppModule } from './app/app.module';

// crouton-api 0.1.0 leaves some rejections unhandled (e.g. a disallowed ?filter= field → 400 then the
// process exits, CROUTON-ISSUES #28). Log them instead of letting one bad request take the API down.
process.on('unhandledRejection', (reason) => {
  Logger.error(reason instanceof Error ? reason.stack ?? reason.message : String(reason), 'unhandledRejection');
});

const bootstrap = async () => {
  const app = await NestFactory.create(AppModule);
  app.enableCors();

  const config = new DocumentBuilder()
    .setTitle('EVWRIT admin')
    .setVersion('0.0.1')
    .build();
  const document = await applyResourceTagDescriptions(
    app,
    SwaggerModule.createDocument(app, config),
  );
  SwaggerModule.setup('docs', app, document);

  const port = process.env.BACKEND_PORT || process.env.PORT || 3000;
  await app.listen(port);
  Logger.log(`Application running on http://localhost:${port}`);
};

bootstrap();
