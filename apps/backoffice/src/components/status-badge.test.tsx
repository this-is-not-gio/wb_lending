// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  it('shows an info "Pending checker" badge instead of the raw enum', () => {
    render(<StatusBadge status="PENDING_CHECKER" />);
    const el = screen.getByText('Pending checker');
    expect(el.getAttribute('data-tone')).toBe('info');
    expect(screen.queryByText('PENDING_CHECKER')).toBeNull();
  });

  it('shows a danger "Declined" badge', () => {
    render(<StatusBadge status="DECLINED" />);
    expect(screen.getByText('Declined').getAttribute('data-tone')).toBe('danger');
  });

  it('renders an unknown status as a neutral badge with the raw value', () => {
    render(<StatusBadge status="SOMETHING_NEW" />);
    const el = screen.getByText('SOMETHING_NEW');
    expect(el.getAttribute('data-tone')).toBe('neutral');
  });
});
