import { screen } from '@testing-library/react-native';

type Node = { children?: (Node | string)[] | null; props?: Record<string, unknown> } | string;

/** Ekrandaki tüm metin ve erişilebilirlik etiketlerini tek dizgede toplar (yasak içerik aramak için). */
export function allRenderedText(): string {
  const out: string[] = [];
  const walk = (n: Node | Node[] | null) => {
    if (n == null) return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (typeof n === 'string') return void out.push(n);
    const label = n.props?.accessibilityLabel ?? n.props?.['aria-label'];
    if (typeof label === 'string') out.push(label);
    (n.children ?? []).forEach(walk);
  };
  walk(screen.toJSON() as Node | Node[] | null);
  return out.join(' ');
}
