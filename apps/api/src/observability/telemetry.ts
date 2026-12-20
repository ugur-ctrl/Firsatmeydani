import type { IncomingMessage } from 'node:http';
import type { Span } from '@opentelemetry/api';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { PrismaInstrumentation } from '@prisma/instrumentation';

/**
 * OpenTelemetry (izleme + metrik). Varsayılan KAPALI: `OTEL_EXPORTER_OTLP_ENDPOINT` yoksa SDK başlatılmaz ve
 * `@opentelemetry/api` çağrıları no-op kalır (ek maliyet yok, dışarı veri gitmez).
 *
 * Span'ler: HTTP (gelen/giden), Express, PostgreSQL (pg + Prisma), Redis (ioredis; BullMQ dahil), sağlayıcı
 * çağrıları (`provider.*`, ResilientAdapter), outbox/saga işleri (`outbox.process`).
 * PII: sorgu dizgileri span'e yazılmaz; SQL parametreleri kaydedilmez (pg `enhancedDatabaseReporting` kapalı).
 */
export interface TelemetryHandle {
  shutdown(): Promise<void>;
}

let active: TelemetryHandle | null = null;

const HEALTH = /^\/v1\/health\//;

function stripQuery(span: Span, req: IncomingMessage): void {
  const path = (req.url ?? '').split('?')[0];
  span.setAttribute('http.target', path);
  span.setAttribute('url.path', path);
  span.setAttribute('url.query', '');
}

export function startTelemetry(
  source: NodeJS.ProcessEnv,
  defaultServiceName: string,
): TelemetryHandle | null {
  if (active) return active;
  const endpoint = source.OTEL_EXPORTER_OTLP_ENDPOINT?.replace(/\/$/, '');
  if (!endpoint) return null;
  const sdk = new NodeSDK({
    serviceName: source.OTEL_SERVICE_NAME || defaultServiceName,
    traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${endpoint}/v1/metrics` }),
        exportIntervalMillis: 15_000,
      }),
    ],
    logRecordProcessors: [],
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => HEALTH.test(req.url ?? ''),
        requestHook: (span, req) => {
          if ('headers' in req && !('setHeader' in req)) stripQuery(span, req as IncomingMessage);
        },
      }),
      new ExpressInstrumentation(),
      new PgInstrumentation({ enhancedDatabaseReporting: false }),
      new IORedisInstrumentation(),
      new PrismaInstrumentation(),
    ],
  });
  sdk.start();
  active = { shutdown: () => sdk.shutdown() };
  const stop = () => void active?.shutdown().catch(() => undefined);
  process.once('SIGTERM', stop);
  process.once('beforeExit', stop);
  return active;
}

export function telemetryActive(): boolean {
  return active !== null;
}
