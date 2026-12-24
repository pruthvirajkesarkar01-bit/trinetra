import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';

describe('TRINETRA Phase 2 Web Dashboard', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('renders landing page with brand, tagline, and security commitments', () => {
    render(<App />);
    expect(screen.getByText('TRINETRA')).toBeInTheDocument();
    expect(screen.getByText('shiva is watching you')).toBeInTheDocument();
    expect(
      screen.getByText(/Zero hidden capture\. Full Android compliance\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create Account/i })).toBeInTheDocument();
  });

  it('allows operator login, device connection, and remote control dispatch', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: /Operator Sign In/i }));

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin@trinetra.io' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(await screen.findByText('Registered Devices')).toBeInTheDocument();
    expect(screen.getByText('Field Support Pixel 8')).toBeInTheDocument();

    const connectButtons = screen.getAllByRole('button', { name: /^Connect$/i });
    fireEvent.click(connectButtons[0]);

    expect(await screen.findByText('Remote Interaction')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByText(/nav_action: home/i)).toBeInTheDocument();
  });

  it('supports QR pairing flow and approval preview', async () => {
    localStorage.setItem(
      'trinetra_phase2_session',
      JSON.stringify({
        uid: 'usr_1',
        email: 'admin@trinetra.io',
        displayName: 'Admin',
        sessionTimeoutMinutes: 30,
        requireScreenshotConsent: true,
      })
    );
    window.history.pushState({}, '', '/pair');
    render(<App />);

    expect(screen.getByText('Pair New Android Device')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Preview Approval/i }));
    expect(screen.getByText('Device Paired Successfully')).toBeInTheDocument();
  });

  it('renders settings with session history and logout-all confirmation', () => {
    localStorage.setItem(
      'trinetra_phase2_session',
      JSON.stringify({
        uid: 'usr_1',
        email: 'admin@trinetra.io',
        displayName: 'Admin',
        sessionTimeoutMinutes: 30,
        requireScreenshotConsent: true,
      })
    );
    window.history.pushState({}, '', '/settings');
    render(<App />);

    expect(screen.getByText('Session History')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Logout From All Devices/i }));
    expect(screen.getByRole('button', { name: /Confirm Logout All/i })).toBeInTheDocument();
  });
});
