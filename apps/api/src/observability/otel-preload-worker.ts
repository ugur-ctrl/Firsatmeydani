/** İşçi süreci (worker.ts) için otel-preload eşi. */
import { startTelemetry } from './telemetry';

startTelemetry(process.env, 'firsatmeydani-worker');
