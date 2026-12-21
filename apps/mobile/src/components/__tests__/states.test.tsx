import { render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { SkeletonList } from '../states';

let mockReduced = false;
jest.mock('@/lib/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));

describe('SkeletonList hareket azaltma (FG-11)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('hareketi azalt açıkken nabız döngüsü başlatılmaz', async () => {
    mockReduced = true;
    const loop = jest.spyOn(Animated, 'loop');
    await render(<SkeletonList count={1} label="Yükleniyor" />);
    expect(screen.getByTestId('yukleniyor')).toBeTruthy();
    expect(loop).not.toHaveBeenCalled();
  });

  it('tercih kapalıyken nabız döngüsü başlar', async () => {
    mockReduced = false;
    const loop = jest.spyOn(Animated, 'loop');
    const view = await render(<SkeletonList count={1} label="Yükleniyor" />);
    expect(loop).toHaveBeenCalledTimes(1);
    await view.unmount();
  });
});
