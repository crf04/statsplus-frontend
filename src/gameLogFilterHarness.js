// Renders the Game Log Filter at a URL and shows where it navigates to. Each
// test file keeps its own jest.mock calls; they apply here too.
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import GameLogFilter from './GameLogFilter';
import './layoutStubs';

export const LocationProbe = () => {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="location">{pathname + search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
    </>
  );
};

export const renderAt = (entries, index) =>
  render(
    <MemoryRouter initialEntries={[entries].flat()} initialIndex={index}>
      <GameLogFilter />
      <LocationProbe />
    </MemoryRouter>,
  );

export const url = () => screen.getByTestId('location').textContent;
