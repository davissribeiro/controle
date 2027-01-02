import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import { saveInvestmentsLock } from '@/modules/finance/lock';
import { NotesModulePage } from './NotesModulePage';

afterEach(async () => {
  await deleteControleDB();
});

describe('NotesModulePage integration', () => {
  it('creates a freeform note with dot/dash lists and clickable links, and a topics note with checkable items', async () => {
    const user = userEvent.setup();
    render(<NotesModulePage />);

    // Create a freeform note with bullet list (- and .) and a link
    await user.click(await screen.findByRole('button', { name: /nova nota/i }));
    await user.type(document.getElementById('note-title-input')!, 'Viagem de férias');
    await user.type(
      document.getElementById('note-content-textarea')!,
      'Checklist rápido:\n- Passaporte\n. Seguro em https://seguro.example.com',
    );
    await user.click(document.getElementById('note-save-btn')!);

    expect(await screen.findByText('Viagem de férias')).toBeInTheDocument();
    expect(screen.getByText('Passaporte')).toBeInTheDocument();
    const link = screen.getByRole('link', {
      name: /https:\/\/seguro\.example\.com/i,
    });
    expect(link).toHaveAttribute('href', 'https://seguro.example.com/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    // Create a topics note and toggle a checkbox inline
    await user.click(document.getElementById('notes-new-btn')!);
    await user.click(document.getElementById('note-format-topics')!);
    await user.type(document.getElementById('note-title-input')!, 'Mercado');
    await user.type(document.getElementById('note-new-topic-input')!, 'Café{Enter}');
    await user.type(document.getElementById('note-new-topic-input')!, 'Leite{Enter}');
    await user.click(document.getElementById('note-save-btn')!);

    expect(await screen.findByText('Mercado')).toBeInTheDocument();
    const cafeCheckbox = screen.getByRole('checkbox', {
      name: /marcar tópico: café/i,
    });
    expect(cafeCheckbox).toHaveAttribute('aria-checked', 'false');
    await user.click(cafeCheckbox);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: /marcar tópico: café/i }),
      ).toHaveAttribute('aria-checked', 'true');
    });
  });

  it('protects Privadas with the same Financeiro PIN, isolates private notes from public search, and re-locks on tab switch', async () => {
    await saveInvestmentsLock('pin', '4321');
    const user = userEvent.setup();
    render(<NotesModulePage />);

    // Open Privadas subtab -> must prompt for the existing Financeiro PIN
    await user.click(document.getElementById('notes-tab-private')!);
    expect(
      await screen.findByText('Notas privadas bloqueadas'),
    ).toBeInTheDocument();

    // Wrong PIN fails
    await user.type(document.getElementById('lock-unlock-pin')!, '0000');
    await user.click(document.getElementById('lock-unlock-submit')!);
    expect(await screen.findByText(/pin incorreto/i)).toBeInTheDocument();

    // Correct Financeiro PIN unlocks
    await user.type(document.getElementById('lock-unlock-pin')!, '4321');
    await user.click(document.getElementById('lock-unlock-submit')!);
    expect(
      await screen.findByText(/área privada desbloqueada/i),
    ).toBeInTheDocument();

    // Create a private note inside Privadas
    await user.click(document.getElementById('notes-new-btn')!);
    await user.type(document.getElementById('note-title-input')!, 'Cofre pessoal');
    await user.type(
      document.getElementById('note-content-textarea')!,
      'Código ultra secreto 9988',
    );
    await user.click(document.getElementById('note-save-btn')!);
    expect(await screen.findByText('Cofre pessoal')).toBeInTheDocument();

    // Switch back to public Notas tab -> private note must NOT appear, even via search
    await user.click(document.getElementById('notes-tab-public')!);
    expect(screen.queryByText('Cofre pessoal')).not.toBeInTheDocument();
    await user.type(document.getElementById('notes-public-search')!, 'secreto');
    expect(screen.queryByText('Cofre pessoal')).not.toBeInTheDocument();

    // Re-enter Privadas -> must be locked again automatically
    await user.click(document.getElementById('notes-tab-private')!);
    expect(
      await screen.findByText('Notas privadas bloqueadas'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Cofre pessoal')).not.toBeInTheDocument();

    // Unlock again, then simulate app going to background -> must re-lock immediately
    await user.type(document.getElementById('lock-unlock-pin')!, '4321');
    await user.click(document.getElementById('lock-unlock-submit')!);
    expect(await screen.findByText('Cofre pessoal')).toBeInTheDocument();

    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(
      await screen.findByText('Notas privadas bloqueadas'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Cofre pessoal')).not.toBeInTheDocument();
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
  });

  it('shows Fixada badge on pinned notes and filters cleanly by format', async () => {
    const user = userEvent.setup();
    render(<NotesModulePage />);

    // Create a pinned freeform note
    await user.click(await screen.findByRole('button', { name: /nova nota/i }));
    await user.type(document.getElementById('note-title-input')!, 'Nota fixa');
    await user.type(document.getElementById('note-content-textarea')!, 'Importante');
    await user.click(document.getElementById('note-toggle-pinned')!);
    await user.click(document.getElementById('note-save-btn')!);

    expect(await screen.findByText('Fixada')).toBeInTheDocument();

    // Create a topics note
    await user.click(document.getElementById('notes-new-btn')!);
    await user.click(document.getElementById('note-format-topics')!);
    await user.type(document.getElementById('note-title-input')!, 'Compras');
    await user.type(document.getElementById('note-new-topic-input')!, 'Pão{Enter}');
    await user.click(document.getElementById('note-save-btn')!);

    expect(await screen.findByText('Compras')).toBeInTheDocument();

    // Filter to topics only
    await user.click(document.getElementById('notes-filter-topics')!);
    expect(screen.getByText('Compras')).toBeInTheDocument();
    expect(screen.queryByText('Nota fixa')).not.toBeInTheDocument();

    // Filter to freeform text only
    await user.click(document.getElementById('notes-filter-text')!);
    expect(screen.getByText('Nota fixa')).toBeInTheDocument();
    expect(screen.queryByText('Compras')).not.toBeInTheDocument();
  });
});
