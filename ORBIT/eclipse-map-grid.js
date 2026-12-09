import {earthPoint} from './solar-eclipse-geometry.js';

const columns = 360;
const rows = 180;

export function mapGrid() {
  return Array.from({length: columns * rows}, (_, index) =>
    earthPoint(Math.floor(index / columns) - 89.5, index % columns - 179.5));
}

export function rowRuns(isVisible, write) {
  for (let row = 0; row < rows; row++) {
    let start = -1;
    for (let col = 0; col <= columns; col++) {
      const visible = col < columns && isVisible(row * columns + col);
      if (visible && start < 0) start = col;
      if (!visible && start >= 0) {
        write(start - 180, col - 180, row - 90);
        start = -1;
      }
    }
  }
}

