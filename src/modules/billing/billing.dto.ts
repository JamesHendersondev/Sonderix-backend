import { registry } from '@/lib/openapi-registry';
import { Plan } from '@prisma/client';
import { z } from 'zod';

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
    plan: z.preprocess((val) => {
      if (Array.isArray(val)) return val[0];
      if (val == null) return '';
      return String(val);
    }, z.nativeEnum(Plan)),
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
