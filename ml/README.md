# TrafficPulse AI Traffic Predictor (`ml/`)

Offline ML training, feature engineering, chronological evaluation, and JSON model artifact export for the TrafficPulse AI Traffic Prediction module.

> **Synthetic Data Disclaimer:** All training and evaluation observations are synthetic demo traffic (`is_simulated = true`, `data_source = "simulated"`) spanning 24 hours (`96` x 15-minute intervals across 10 junctions = `960` observations, `376,099` vehicles, `387,167.65` PCU). This prototype does not capture multi-day, weekday/weekend, or seasonal patterns and is not validated for real-world traffic forecasting.

## Architecture (Zero-Budget Vercel Compatible)

- **Offline Training (`ml/`):** Trains and evaluates Ridge Regression, Random Forest Regressor, Extra Trees Regressor, and Gradient Boosting Regressor across a 5-fold expanding-window walk-forward chronological CV (`3` valid regime folds + `2` excluded cold-start regime folds; final exported artifact trained on `steps 2..75` = `740` rows with `steps 76..95` = `200` rows held out) using a denoised residual delta target (`total_vehicles - wavg_8_vehicles`).
- **Pure-JSON Artifact Export:** Exports the selected model's trees/weights, feature schema, and evaluation report to `backend/src/ai/artifacts/traffic_ml_model_v1.json`.
- **In-Process Express Inference (`backend/src/ai/`):** Executes deterministic inference directly inside the existing Node.js Express backend (compatible with Vercel Hobby serverless deployment at ₹0, requiring no separate Python production server).
- **Grounded AI Explanation (`backend/src/ai/llm-explainer.js`):** Sends only calculated ML metrics to an optional free-tier LLM (`GEMINI_API_KEY` or `GROQ_API_KEY`, server-side only) and falls back cleanly to deterministic structured analytics if no key is configured or the provider is unavailable.

## Commands

```powershell
# Run offline training, chronological evaluation, and artifact export
python ml\train_and_evaluate.py

# Run Python ML unit and pipeline tests
python -m unittest discover -s ml -p "test_*.py" -v
```
