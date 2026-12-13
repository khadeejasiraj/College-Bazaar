import { sendSuccess } from '../utils/response.js';
import { serializeProduct } from '../utils/serializers.js';
import * as ai from '../services/ai.service.js';

export const predictPrice = async (req, res) =>
  sendSuccess(res, {
    message: 'Price prediction generated successfully',
    data: {
      prediction: await ai.predictPrice(req.user, req.body),
      disclaimer:
        'This is an estimate from a machine-learning model trained on a synthetic prototype dataset. Actual resale value may vary. You always choose the final price.',
    },
  });

export const modelInfo = async (_req, res) => sendSuccess(res, { data: { model: await ai.modelInfo() } });

export const recommendations = async (req, res) => {
  const r = await ai.recommendations(req.user, req.validatedQuery.limit);
  return sendSuccess(res, {
    data: {
      type: r.personalized ? 'PERSONALIZED' : 'NONE',
      personalized: r.personalized,
      reason: r.reason,
      algorithm: r.algorithm,
      basedOn: r.basedOn,
      products: r.products.map((x) => ({ ...serializeProduct(x.product), recommendation: { score: x.score, reasons: x.reasons } })),
    },
  });
};

export const popular = async (req, res) => {
  const items = await ai.popularProducts(req.user, req.validatedQuery.limit);
  return sendSuccess(res, {
    data: {
      type: 'POPULAR',
      personalized: false,
      rule: 'Most requested and most viewed active listings in the last 30 days (not personalised).',
      products: items.map((x) => ({ ...serializeProduct(x.product), popularity: x.popularity })),
    },
  });
};
