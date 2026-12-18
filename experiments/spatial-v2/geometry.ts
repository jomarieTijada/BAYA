/** Exact Euclidean distance to ink, in the notebook's square pixel frame. */
function distances(mask: Uint8Array, size: number) {
  const far = 4 * size * size;
  const horizontal = new Float64Array(mask.length);
  const result = new Float64Array(mask.length);
  for (let y = 0; y < size; y++) {
    let last = -2 * size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (mask[i]) last = x;
      horizontal[i] = Math.min(far, (x - last) ** 2);
    }
    last = 3 * size;
    for (let x = size - 1; x >= 0; x--) {
      const i = y * size + x;
      if (mask[i]) last = x;
      horizontal[i] = Math.min(horizontal[i], (x - last) ** 2);
    }
  }
  // Lower envelope of the squared-distance parabolas down each column.
  const site = new Int32Array(size);
  const start = new Float64Array(size + 1);
  for (let x = 0; x < size; x++) {
    let k = 0;
    site[0] = 0; start[0] = -Infinity; start[1] = Infinity;
    for (let q = 1; q < size; q++) {
      let cross: number;
      do {
        const p = site[k];
        cross = (horizontal[q * size + x] + q*q - horizontal[p * size + x] - p*p) / (2*(q-p));
        if (cross > start[k]) break;
        k--;
      } while (k >= 0);
      site[++k] = q; start[k] = cross; start[k+1] = Infinity;
    }
    k = 0;
    for (let y = 0; y < size; y++) {
      while (start[k+1] < y) k++;
      result[y * size + x] = Math.sqrt(horizontal[site[k] * size + x] + (y-site[k]) ** 2);
    }
  }
  return result;
}

function largestComponent(mask: Uint8Array, size: number) {
  const stack: number[] = [];
  let largest = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    stack.push(i); mask[i] = 0;
    let count = 0;
    while (stack.length) {
      const p = stack.pop()!, x = p % size, y = Math.floor(p / size);
      count++;
      for (let yy = Math.max(0,y-1); yy <= Math.min(size-1,y+1); yy++) {
        for (let xx = Math.max(0,x-1); xx <= Math.min(size-1,x+1); xx++) {
          const n = yy*size+xx;
          if (mask[n]) { mask[n] = 0; stack.push(n); }
        }
      }
    }
    largest = Math.max(largest, count);
  }
  return largest;
}

export function referenceFields(masks: Uint8Array[], size: number, shift: number) {
  return masks.flatMap((mask, template) => [[0,0],[-shift,0],[shift,0],[0,-shift],[0,shift]].map(([dx,dy]) => {
    const aligned = new Uint8Array(mask.length);
    const pixels: number[] = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const xx = x + dx, yy = y + dy;
      if (mask[y*size+x] && xx>=0 && yy>=0 && xx<size && yy<size) {
        const i = yy*size+xx;
        aligned[i] = 1; pixels.push(i);
      }
    }
    return {template, dx, dy, pixels, distance: Float32Array.from(distances(aligned, size))};
  }).filter(field => field.pixels.length));
}

export function geometry(mask: Uint8Array, size: number, refs: ReturnType<typeof referenceFields>, tolerance: number) {
  const pixels: number[] = [];
  mask.forEach((ink,i) => { if (ink) pixels.push(i); });
  if (pixels.length < 2 || !refs.length) throw Error('Insufficient ink or missing reference');
  const distance = distances(mask,size);
  let best: {precision:number; coverage:number; chamfer_px:number; fscore:number; extra_component_fraction:number; template:number; dx:number; dy:number} | undefined;
  for (const ref of refs) {
    let near = 0, covered = 0, forward = 0, reverse = 0;
    for (const i of pixels) { const d = ref.distance[i]; near += Number(d<=tolerance); forward += d; }
    for (const i of ref.pixels) { const d = distance[i]; covered += Number(d<=tolerance); reverse += d; }
    const precision = near/pixels.length, coverage = covered/ref.pixels.length;
    const fscore = 2*precision*coverage/Math.max(1e-9,precision+coverage);
    const chamfer_px = (forward/pixels.length+reverse/ref.pixels.length)/2;
    if (best && (fscore < best.fscore || (fscore === best.fscore && chamfer_px >= best.chamfer_px))) continue;
    const extra = mask.map((ink,i) => Number(ink && ref.distance[i]>tolerance));
    best = {precision,coverage,fscore,chamfer_px,extra_component_fraction:largestComponent(extra,size)/pixels.length,
      template:ref.template,dx:ref.dx,dy:ref.dy};
  }
  return best!;
}
