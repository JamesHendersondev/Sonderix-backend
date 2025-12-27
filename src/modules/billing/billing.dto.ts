import { Plan } from '@prisma/client';
import { z } from 'zod';

import { registry } from '@/lib/openapi-registry';
import { firstOrPrimitive } from '@/shared/utils/dto.util';

/**
 * @openapi
 * components:
 *   schemas:
 *     CreateCheckoutSessionInput:
 *       type: object
 *       required:
 *         - plan
 *       properties:
 *         plan:
 *           type: string
 *           enum:
 *             - STARTER
 *             - PRO
 *             - ENTERPRISE
 *           description: Subscription plan to purchase.
 */

const createCheckoutSessionSchema = z.object({
  body: z.object({
    plan: z.preprocess((v) => firstOrPrimitive(v, 'string'), z.enum(Plan)),
  }),
});
registry.register(
  'CreateCheckoutSessionInput',
  createCheckoutSessionSchema.shape.body.openapi({
    description:
      'Plan identifier required to initialize a Stripe checkout session.',
  })
);

export type createCheckoutSessionSchemaType = z.infer<
  typeof createCheckoutSessionSchema
>;

export { createCheckoutSessionSchema };
