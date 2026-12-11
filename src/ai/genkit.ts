import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';

export const ai = genkit({
  plugins: [
    googleAI({
      // The Gemini 1.5 Flash model is a good general-purpose model for text generation.
      // The `temperature` parameter controls the randomness of the output.
      // A temperature of 0.2 is good for keeping the output factual.
      generationConfig: {temperature: 0.2},
    }),
  ],
  // The model to use for generation.
  model: 'googleai/gemini-1.5-flash',
  // 'debug' logs full prompts and model output, which can contain user-supplied
  // data. Keep production logging at 'warn' to avoid writing sensitive input to
  // logs. See docs/SECURITY_FIXES.md.
  logLevel: 'warn',
  // Flow state and traces default to in-memory storage. The previous
  // `flowStateStore: 'file'` / `traceStore: 'file'` settings wrote prompt and
  // trace data to local disk, which is unsafe on shared or serverless hosts.
});
