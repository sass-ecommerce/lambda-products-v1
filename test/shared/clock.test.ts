import { nextVersion } from '../../src/shared/clock';

it('usa la hora actual, o 1 ms después de la versión anterior si el reloj no avanzó', () => {
  const previous = '2026-01-01T00:00:00.000Z';
  expect(nextVersion(previous, new Date('2026-01-01T00:00:05.000Z'))).toBe(
    '2026-01-01T00:00:05.000Z',
  );
  expect(nextVersion(previous, new Date('2025-12-31T23:59:59.000Z'))).toBe(
    '2026-01-01T00:00:00.001Z',
  );
});
