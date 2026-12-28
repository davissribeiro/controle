import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => false),
  nativeShare: vi.fn(async () => ({ activityType: 'whatsapp' })),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: mocks.isNativePlatform,
  },
}));

vi.mock('@capacitor/share', () => ({
  Share: {
    share: mocks.nativeShare,
  },
}));

import { shareSummaryText } from './share';

describe('shareSummaryText & PWA assets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isNativePlatform.mockReturnValue(false);
  });

  it('usa Capacitor Share quando está em plataforma nativa', async () => {
    mocks.isNativePlatform.mockReturnValue(true);

    const outcome = await shareSummaryText({
      title: 'Acertos Pais',
      text: 'Total: R$ 200,00',
    });

    expect(outcome).toBe('native');
    expect(mocks.nativeShare).toHaveBeenCalledWith({
      title: 'Acertos Pais',
      text: 'Total: R$ 200,00',
      dialogTitle: 'Acertos Pais',
    });
  });

  it('usa Web Share API na web quando disponível e faz fallback para clipboard', async () => {
    const shareSpy = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: shareSpy,
    });

    const webOutcome = await shareSummaryText({
      title: 'Acertos',
      text: 'Resumo do mês',
    });
    expect(webOutcome).toBe('web-share');
    expect(shareSpy).toHaveBeenCalled();

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    const writeTextSpy = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });

    const clipOutcome = await shareSummaryText({
      title: 'Acertos',
      text: 'Resumo copiado',
    });
    expect(clipOutcome).toBe('clipboard');
    expect(writeTextSpy).toHaveBeenCalledWith('Resumo copiado');
  });

  it('manifest.webmanifest e service worker existem com ícones válidos em public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const manifestPath = path.join(publicDir, 'manifest.webmanifest');
    const swPath = path.join(publicDir, 'sw.js');

    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(swPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      name: string;
      short_name: string;
      display: string;
      icons: Array<{ src: string }>;
    };

    expect(manifest.short_name).toBe('Controle');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);

    for (const icon of manifest.icons) {
      const iconFile = path.join(publicDir, icon.src.replace(/^\//, ''));
      expect(fs.existsSync(iconFile)).toBe(true);
    }
  });
});
