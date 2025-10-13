import path from 'path';
import swaggerJSDoc, { type Options } from 'swagger-jsdoc';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { env } from '@/config/env';

extendZodWithOpenApi(z);

const definition = {
  openapi: '3.0.0',
  info: {
    title: 'Sonderix API',
    version: '1.0.0',
    description: 'Contract-first documentation for the Sonderix platform APIs.',
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}`,
      description: 'Local development server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
} as const;

const options: Options = {
  definition,
  apis: [
    path.resolve(process.cwd(), 'src/modules/**/*.routes.{ts,js}'),
    path.resolve(process.cwd(), 'src/modules/**/*.dto.{ts,js}'),
  ],
};

const openApiSpecification = swaggerJSDoc(options);

export { openApiSpecification };
export type { Options as SwaggerOptions };
