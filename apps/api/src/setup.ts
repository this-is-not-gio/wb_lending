import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Shared by main.ts and the e2e tests so both run the same pipeline. */
export function configureApp(app: INestApplication): INestApplication {
  // Express does not route `//` as `/`, so a doubled slash would reach no handler and no guard. Collapse them in the
  // path (query untouched) so ModuleGuard sees the same route as for the single-slash path (tenant-settings).
  app.use((req: { url: string }, _res: unknown, next: () => void) => {
    const q = req.url.indexOf('?');
    const path = q === -1 ? req.url : req.url.slice(0, q);
    if (path.includes('//')) req.url = path.replace(/\/{2,}/g, '/') + (q === -1 ? '' : req.url.slice(q));
    next();
  });
  app.enableCors({ origin: process.env.BACKOFFICE_ORIGIN ?? 'http://localhost:3000' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  const doc = new DocumentBuilder()
    .setTitle('WhiteBank Lending API')
    .setDescription('Demo access is simulated: POST /auth/demo-login with a seeded staff id.')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, doc), {
    useGlobalPrefix: false,
  });
  return app;
}
