import { preprocessing } from './bayaBundle';

const size = preprocessing.image_size;
const pixels = size * size;

export function* inkComponents(points: number[]) {
  const mask = new Uint8Array(pixels);
  for (const i of points) mask[i] = 1;
  for (const i of points) {
    if (!mask[i]) continue;
    const queue = [i];
    mask[i] = 0;
    for (const index of queue) {
      const x = index % size;
      const y = Math.floor(index / size);
      for (let yy = Math.max(0, y - 1); yy <= Math.min(size - 1, y + 1); yy++)
        for (
          let xx = Math.max(0, x - 1);
          xx <= Math.min(size - 1, x + 1);
          xx++
        ) {
          const n = yy * size + xx;
          if (mask[n]) {
            mask[n] = 0;
            queue.push(n);
          }
        }
    }
    yield queue;
  }
}
