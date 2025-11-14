import '@/modules/auth/auth.dto';
import '@/modules/users/users.dto';
import '@/modules/account/account.dto';
import '@/modules/tfa/tfa.dto';
import '@/modules/admin/admin.dto';
import '@/modules/billing/billing.dto';

import { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import type { ComponentsObject, OpenAPIObject } from 'openapi3-ts/oas30';
import path from 'path';
import swaggerJSDoc, { type Options } from 'swagger-jsdoc';

import { env } from '@/config/env';
import { registry } from '@/lib/openapi-registry';

const registryGenerator = new OpenApiGeneratorV3(registry.definitions);
const generatedComponents = registryGenerator.generateComponents().components;
const registryComponents = generatedComponents ?? ({} as ComponentsObject);

const definition = {
  openapi: '3.0.0',
  info: {
    title: 'Sonderix API',
    version: '1.0.0',
    description: 'Contract-first documentation for the Sonderix platform APIs.',
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}/api/v1`,
      description: 'Local development server',
    },
  ],
  components: {
    ...registryComponents,
    securitySchemes: {
      ...(registryComponents.securitySchemes ?? {}),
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

const openApiSpecification = swaggerJSDoc(options) as OpenAPIObject;

openApiSpecification.components = {
  ...registryComponents,
  ...openApiSpecification.components,
  schemas: {
    ...registryComponents.schemas,
    ...(openApiSpecification.components?.schemas ?? {}),
  },
  securitySchemes: {
    ...(registryComponents.securitySchemes ?? {}),
    ...(openApiSpecification.components?.securitySchemes ?? {}),
    bearerAuth:
      registryComponents.securitySchemes?.bearerAuth ??
      definition.components.securitySchemes.bearerAuth,
  },
};

export { openApiSpecification };
export type { Options as SwaggerOptions };
