/**
 * Fecha de la próxima versión del producto: ahora, o 1 ms después de la
 * anterior si el reloj no avanzó. La lectura pública ordena los eventos por
 * esta fecha, así que dos versiones nunca la comparten.
 */
export const nextVersion = (previous: string, now: Date = new Date()): string => {
  const floor = Date.parse(previous) + 1;
  return new Date(Math.max(now.getTime(), Number.isNaN(floor) ? 0 : floor)).toISOString();
};
