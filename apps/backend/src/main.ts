import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

import { applyResourceTagDescriptions } from '@ghentcdh/crouton-api';

import { AppModule } from './app/app.module';

// crouton-api 0.1.0 leaves some rejections unhandled (e.g. a disallowed ?filter= field → 400 then the
// process exits, CROUTON-ISSUES #28). Log them instead of letting one bad request take the API down.
process.on('unhandledRejection', (reason) => {
  Logger.error(reason instanceof Error ? reason.stack ?? reason.message : String(reason), 'unhandledRejection');
});

const bootstrap = async () => {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Security headers (crouton 0.2.0 scaffold). CSP is left to the frontend host (Swagger UI at /docs needs
  // inline scripts); CORP allows the frontend to embed files served by the API (papyrus images).
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // The frontend calls the API through its /api proxy (same origin), so CORS is off unless CORS_ORIGINS
  // (comma-separated) is set.
  const corsOrigins = (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (corsOrigins.length) app.enableCors({ origin: corsOrigins });
  // Behind reverse proxies, TRUST_PROXY (number of proxy hops, or an Express trust-proxy value) lets the
  // rate limiter see client IPs. The prod image sets 2: the host's Caddy + the in-image Caddy.
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy) app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);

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
