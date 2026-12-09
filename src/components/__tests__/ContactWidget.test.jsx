/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import ContactWidget from '../ContactWidget';

describe('ContactWidget', () => {
  it('shows only the button at first', () => {
    render(<ContactWidget />);
    expect(screen.getByRole('button', { name: 'Open contact options' })).toBeInTheDocument();
    expect(screen.queryByText('Contact CEOTR')).not.toBeInTheDocument();
  });

  it('opens and closes the contact panel', () => {
    render(<ContactWidget />);
    fireEvent.click(screen.getByRole('button', { name: 'Open contact options' }));
    expect(screen.getByText('Contact CEOTR')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ceotrlimited@gmail.com/ })).toHaveAttribute('href', 'mailto:ceotrlimited@gmail.com');
    expect(screen.getByRole('link', { name: /\+234 806 450 8595/ })).toHaveAttribute('href', 'tel:+2348064508595');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Contact CEOTR')).not.toBeInTheDocument();
  });
});
