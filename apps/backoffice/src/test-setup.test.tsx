// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('tsx + jsdom test setup', () => {
  it('compiles TSX and renders into a DOM', () => {
    render(<p>hello</p>);
    expect(screen.getByText('hello')).toBeTruthy();
  });

  it('actually fails when the assertion is wrong', () => {
    render(<p>hello</p>);
    expect(() => expect(screen.queryByText('nope')).toBeTruthy()).toThrow();
  });
});
