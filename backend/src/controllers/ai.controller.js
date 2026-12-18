import {
  explainAiPredictions,
  getAiModelEvaluation,
  getJunctionAiPredictions,
  listAiPredictions,
  predictTrafficWithMl,
} from '../services/ai.service.js';

function buildAiMeta(extra = {}) {
  return {
    apiVersion: 'v1',
    isPredicted: true,
    isSimulationData: true,
    isSimulatedBasis: true,
    dataSource: 'synthetic_historical_observations',
    note: 'Experimental ML predictions derived from 24h synthetic demo observations; not validated for real-world traffic forecasting.',
    ...extra,
  };
}

/**
 * Creates controller handlers for /api/v1/ai endpoints.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createAiController(dependencies = {}) {
  const { supabaseClient = null } = dependencies;

  async function postPredict(req, res, next) {
    try {
      const data = await predictTrafficWithMl(supabaseClient, req.body);
      res.status(200).json({
        success: true,
        data,
        meta: buildAiMeta({
          model: data.model,
          modelType: data.modelType,
          storageStatus: data.storageStatus,
          insertedForecasts: data.insertedForecasts,
        }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function getPredictions(req, res, next) {
    try {
      const data = await listAiPredictions(supabaseClient, req.query);
      res.status(200).json({
        success: true,
        data,
        meta: buildAiMeta({ count: data.length }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function getJunctionPredictions(req, res, next) {
    try {
      const data = await getJunctionAiPredictions(supabaseClient, req.params.junctionId, req.query);
      res.status(200).json({
        success: true,
        data,
        meta: buildAiMeta({
          source: data.source,
          count: data.predictions.length,
        }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function getModelEvaluation(_req, res, next) {
    try {
      const data = getAiModelEvaluation();
      res.status(200).json({
        success: true,
        data,
        meta: buildAiMeta({
          model: data.modelName,
          modelType: data.selectedModelType,
        }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function postExplain(req, res, next) {
    try {
      const data = await explainAiPredictions(supabaseClient, req.body);
      res.status(200).json({
        success: true,
        data,
        meta: buildAiMeta({
          explanationProvider: data.explanation?.provider,
          llmUsed: Boolean(data.explanation?.llmUsed),
        }),
      });
    } catch (err) {
      next(err);
    }
  }

  return {
    postPredict,
    getPredictions,
    getJunctionPredictions,
    getModelEvaluation,
    postExplain,
  };
}
