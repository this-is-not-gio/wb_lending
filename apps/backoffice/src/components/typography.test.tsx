// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Mono, PageHeader } from './typography';

describe('Mono', () => {
  it('renders references in the monospace font', () => {
    render(<Mono>LN-00007</Mono>);
    const el = screen.getByText('LN-00007');
    expect(el.className).toContain('font-mono');
  });
});

describe('PageHeader', () => {
  it('renders title, description and actions', () => {
    render(<PageHeader title="Cases" description="All applications" actions={<button>Go</button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Cases' })).toBeTruthy();
    expect(screen.getByText('All applications')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go' })).toBeTruthy();
  });
});
