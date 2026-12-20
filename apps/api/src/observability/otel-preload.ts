/**
 * API giriş noktasında (main.ts) İLK import olmalıdır: enstrümantasyon http/pg/ioredis modülleri yüklenmeden
 * önce kurulur. `OTEL_EXPORTER_OTLP_ENDPOINT` yoksa hiçbir şey yapmaz.
 */
import { startTelemetry } from './telemetry';

startTelemetry(process.env, 'firsatmeydani-api');
