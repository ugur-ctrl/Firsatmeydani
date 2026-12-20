import { trace } from '@opentelemetry/api';
import { Writable } from 'node:stream';
import { trustProxyValue } from '../bootstrap';
import { maskText } from '../common/security/mask';
import { createLogger } from './logger';
import { runWithRequestId } from './request-context';
import { startTelemetry, telemetryActive } from './telemetry';

describe('OpenTelemetry varsayılan kapalı', () => {
  it('OTEL_EXPORTER_OTLP_ENDPOINT yoksa SDK başlamaz ve izleyici no-op kalır', () => {
    expect(startTelemetry({}, 'test')).toBeNull();
    expect(startTelemetry({ OTEL_EXPORTER_OTLP_ENDPOINT: '' }, 'test')).toBeNull();
    expect(telemetryActive()).toBe(false);
    const span = trace.getTracer('t').startSpan('x');
    expect(span.isRecording()).toBe(false);
    expect(span.spanContext().traceId).toBe('00000000000000000000000000000000');
    span.end();
  });
});

describe('yapılandırılmış log', () => {
  function capture() {
    const lines: Record<string, unknown>[] = [];
    const dest = new Writable({
      write(chunk: Buffer, _enc, cb) {
        lines.push(JSON.parse(chunk.toString()));
        cb();
      },
    });
    return { lines, logger: createLogger({ level: 'info', service: 'test' }, dest) };
  }

  it('JSON satırı istek kimliğini taşır; gizli alanlar maskelenir', async () => {
    const { lines, logger } = capture();
    runWithRequestId('istek-0000-1111', () =>
      logger.info({ user: { password: 'gizli-parola', refreshToken: 'rt' } }, 'giriş'),
    );
    await new Promise((r) => setImmediate(r));
    expect(lines[0]).toMatchObject({
      level: 'info',
      service: 'test',
      requestId: 'istek-0000-1111',
      msg: 'giriş',
    });
    expect(JSON.stringify(lines[0])).not.toMatch(/gizli-parola|"rt"/);
  });
});

describe('maskText', () => {
  it('e-posta, TC kimlik no ve telefon maskelenir; kısa sayılar korunur', () => {
    const out = maskText(
      'ayse.yilmaz@example.com 10000000146 +90 555 111 22 33 PNR ABC123 tutar 4984',
    );
    expect(out).toBe('a***@example.com [KİMLİK NO] [TELEFON] PNR ABC123 tutar 4984');
  });
});

describe('TRUST_PROXY', () => {
  it('false/sayı/liste kabul; "true" güvensiz olduğu için reddedilir', () => {
    expect(trustProxyValue('false')).toBe(false);
    expect(trustProxyValue('')).toBe(false);
    expect(trustProxyValue('1')).toBe(1);
    expect(trustProxyValue('10.0.0.0/8, loopback')).toBe('10.0.0.0/8, loopback');
    expect(() => trustProxyValue('true')).toThrow(/güvensiz/);
  });
});
