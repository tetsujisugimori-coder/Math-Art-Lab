import { writeFileSync } from 'node:fs';
import { materials, samples, SIZE, SCALE, SEGMENTS, SEED } from './geometry.mjs';
const geometry = Object.fromEntries(Object.entries(materials).map(([name,item])=>[name,{formula:item.formula,points:samples(name)}]));
writeFileSync(process.argv[2] ?? 'coordinates.json',JSON.stringify({SIZE,SCALE,SEGMENTS,SEED,geometry},null,2));
