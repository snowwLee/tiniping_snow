import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App.jsx';
import characters from './data/characters.json';
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });
it('Pages subpath works for start, gallery, quiz and result images', () => {
  vi.stubEnv('BASE_URL', '/tiniping_snow/');
  render(<App />);
  const gallery = document.querySelector('details');
  fireEvent.click(gallery.querySelector('summary'));
  for (const character of characters) {
    expect(within(gallery).getByAltText(character.name).getAttribute('src')).toBe('/tiniping_snow' + character.image);
  }
  const assertImagePaths = () => {
    for (const image of document.querySelectorAll('img')) {
      expect(image.getAttribute('src')).toMatch(/^\/tiniping_snow\/images\/characters\//);
    }
  };
  assertImagePaths();
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1' } });
  fireEvent.submit(document.querySelector('form'));
  assertImagePaths();
  const src = document.querySelector('.portrait-stage img').getAttribute('src');
  const answer = characters.find((c) => '/tiniping_snow' + c.image === src);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(answer.name) }));
  fireEvent.click(document.querySelector('.confirm-area button'));
  fireEvent.click(document.querySelector('.feedback button'));
  expect(document.querySelector('.result-screen')).toBeTruthy();
  assertImagePaths();
});
