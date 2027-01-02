import { describe, expect, it } from 'vitest';
import { sanitizeExternalUrl } from '@/core/platform/links';
import {
  applyFreeformEnterKey,
  freeformToTopics,
  parseFreeformBlocks,
  toggleBulletOnCurrentLine,
  tokenizeTextWithLinks,
  topicsToFreeform,
} from './utils';

describe('Notes freeform parser (dot/dash bullet lists)', () => {
  it('identifies dash (-, –), dot (. / •), and asterisk (*) lists inside freeform text', () => {
    const content = [
      'Resumo da reunião:',
      '- Revisar orçamento',
      '-Comprar passagem',
      '. Enviar documentos',
      '• Confirmar horário',
      '* Separar recibos',
      '',
      'Observações finais:',
      '...continuando depois',
      '-10 graus na previsão',
    ].join('\n');

    const blocks = parseFreeformBlocks(content);
    expect(blocks).toEqual([
      { type: 'paragraph', lines: ['Resumo da reunião:'] },
      {
        type: 'list',
        items: [
          'Revisar orçamento',
          'Comprar passagem',
          'Enviar documentos',
          'Confirmar horário',
          'Separar recibos',
        ],
      },
      {
        type: 'paragraph',
        lines: [
          'Observações finais:',
          '...continuando depois',
          '-10 graus na previsão',
        ],
      },
    ]);
  });

  it('separates consecutive lists across blank lines', () => {
    const content = '- Item A\n- Item B\n\n. Item C';
    expect(parseFreeformBlocks(content)).toEqual([
      { type: 'list', items: ['Item A', 'Item B'] },
      { type: 'list', items: ['Item C'] },
    ]);
  });

  it('continues bullet marker on Enter and exits list on empty bullet line', () => {
    const text = 'Lista:\n- Café';
    const cont = applyFreeformEnterKey(text, text.length, text.length);
    expect(cont).toEqual({
      value: 'Lista:\n- Café\n- ',
      cursor: 'Lista:\n- Café\n- '.length,
    });

    const dotText = '. Primeiro item';
    const dotCont = applyFreeformEnterKey(dotText, dotText.length, dotText.length);
    expect(dotCont).toEqual({
      value: '. Primeiro item\n. ',
      cursor: '. Primeiro item\n. '.length,
    });

    // Empty bullet exits cleanly
    const emptyBullet = 'Lista:\n- ';
    const exited = applyFreeformEnterKey(
      emptyBullet,
      emptyBullet.length,
      emptyBullet.length,
    );
    expect(exited).toEqual({
      value: 'Lista:\n',
      cursor: 'Lista:\n'.length,
    });

    // Normal text returns null (default newline behavior)
    expect(applyFreeformEnterKey('Texto normal', 12, 12)).toBeNull();
  });

  it('toggles bullet prefix and converts between freeform text and topics', () => {
    const toggledOn = toggleBulletOnCurrentLine('Comprar leite', 5);
    expect(toggledOn.value).toBe('- Comprar leite');

    const toggledOff = toggleBulletOnCurrentLine(toggledOn.value, 7);
    expect(toggledOff.value).toBe('Comprar leite');

    let seq = 0;
    const topics = freeformToTopics('- Café\n. Pão\nFrutas', () => `t${++seq}`);
    expect(topics).toEqual([
      { id: 't1', text: 'Café', checked: false },
      { id: 't2', text: 'Pão', checked: false },
      { id: 't3', text: 'Frutas', checked: false },
    ]);
    expect(topicsToFreeform(topics)).toBe('- Café\n- Pão\n- Frutas');
  });
});

describe('Notes link detection and URL sanitization', () => {
  it('tokenizes https, http, and www links while trimming trailing punctuation', () => {
    const tokens = tokenizeTextWithLinks(
      'Veja (https://example.com/docs?q=1), e também www.google.com.',
    );

    expect(tokens).toEqual([
      { type: 'text', value: 'Veja (' },
      {
        type: 'link',
        label: 'https://example.com/docs?q=1',
        href: 'https://example.com/docs?q=1',
      },
      { type: 'text', value: '), e também ' },
      {
        type: 'link',
        label: 'www.google.com',
        href: 'https://www.google.com/',
      },
      { type: 'text', value: '.' },
    ]);
  });

  it('rejects dangerous URL protocols like javascript: and data:', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,<h1>x</h1>')).toBeNull();
    expect(sanitizeExternalUrl('https://controle-pessoal.cloud.run')).toBe(
      'https://controle-pessoal.cloud.run/',
    );
  });
});
