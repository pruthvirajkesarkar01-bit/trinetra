import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RemoteInteractionPanel } from './RemoteInteractionPanel';

describe('RemoteInteractionPanel Security Gates', () => {
  it('disables all remote controls when session is not authorized', () => {
    const onCommand = vi.fn();
    render(
      <RemoteInteractionPanel
        authorized={false}
        accessibilityEnabled={true}
        logs={[]}
        onCommand={onCommand}
      />
    );

    expect(screen.getByText('Locked')).toBeInTheDocument();
    const homeBtn = screen.getByRole('button', { name: 'Home' });
    expect(homeBtn).toBeDisabled();
    fireEvent.click(homeBtn);
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('enforces view-only mode when Android Accessibility permission is disabled', () => {
    const onCommand = vi.fn();
    render(
      <RemoteInteractionPanel
        authorized={true}
        accessibilityEnabled={false}
        logs={[]}
        onCommand={onCommand}
      />
    );

    expect(screen.getByText(/View-only mode active/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.getByLabelText(/Keyboard Input/i)).toBeDisabled();
  });
});
