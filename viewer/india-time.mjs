// Keep the simulation epoch in UTC and use the fixed IST offset for the UI.
const offsetMillis = 330 * 60000;
export const indiaWallClock = instant => new Date(+instant + offsetMillis);
export const indiaDateInput = instant => indiaWallClock(instant).toISOString().slice(0, 19);
export const parseIndiaDateInput = input => Date.parse(input + '+05:30');
