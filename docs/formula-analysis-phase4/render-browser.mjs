import {AST, coordinates, HEIGHT, inkPixels, paintCanvas, parameters, shaderExpression, VERTICES, WIDTH} from './render-kernel.mjs';

const rgba = [31/255, 65/255, 109/255, 1];
const fragment = '#version 300 es\nprecision highp float; out vec4 pixel; void main(){pixel=vec4(' + rgba.join(',') + '); }';
const coordinateVertex = '#version 300 es\nlayout(location=0) in vec2 xy; void main(){gl_Position=vec4(xy,0,1);}';
const directVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 data;
uniform float phase;
out vec2 sampled;
void main(){float x=data.x; float baseline=data.y; float amplitude=data.z;
  sampled=vec2(x,${shaderExpression(AST)}); gl_Position=vec4(sampled,0,1);}`;

function program(gl, vertexSource, fragmentSource, capture) {
  const makeShader = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const vertex = makeShader(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = makeShader(gl.FRAGMENT_SHADER, fragmentSource);
  const result = gl.createProgram();
  gl.attachShader(result, vertex);
  gl.attachShader(result, fragmentShader);
  if (capture) gl.transformFeedbackVaryings(result, ['sampled'], gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
  gl.deleteShader(vertex);
  gl.deleteShader(fragmentShader);
  gl.useProgram(result);
  return result;
}

function webgl(canvas) {
  const gl = canvas.getContext('webgl2', {alpha:true, antialias:false, preserveDrawingBuffer:true});
  if (!gl) throw new Error('WebGL2 unavailable');
  gl.viewport(0, 0, WIDTH, HEIGHT);
  gl.clearColor(0, 0, 0, 0);
  return gl;
}

function captureInk(gl) {
  const output = new Uint8Array(WIDTH * HEIGHT * 4);
  gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, output);
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new Error('GL error: ' + error);
  return inkPixels(output);
}

function vertexRenderer(canvas, directInput) {
  const gl = webgl(canvas);
  const direct = Boolean(directInput);
  const shader = program(gl, direct ? directVertex : coordinateVertex, fragment, direct);
  const phaseLocation = gl.getUniformLocation(shader, 'phase');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  if (direct) gl.bufferData(gl.ARRAY_BUFFER, directInput, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, direct ? 3 : 2, gl.FLOAT, false, 0, 0);
  const paint = (values, phase) => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (direct) gl.uniform1f(phaseLocation, phase);
    else gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, direct ? directInput.length / 3 : values.length / 2);
  };
  return {gl, phaseLocation, paint};
}

function rasterRenderer(canvas) {
  const gl = webgl(canvas);
  program(gl, `#version 300 es
    out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    uv=(p+1.)*.5; gl_Position=vec4(p,0,1); }`, `#version 300 es
    precision highp float; uniform sampler2D raster; in vec2 uv; out vec4 pixel;
    void main(){pixel=texture(raster,uv);}`);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDTH, HEIGHT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const paint = (source) => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return {gl, paint};
}

function workerClient() {
  const worker = new Worker('./render-worker.mjs', {type:'module'});
  let serial = 0, pending = null;
  worker.onmessage = ({data}) => {
    if (!pending || data.id !== pending.id) return;
    const {done, fail} = pending;
    pending = null;
    if (data.error) fail(new Error(data.error));
    else done(data);
  };
  worker.onerror = (event) => pending?.fail(new Error(event.message));
  const ask = (payload, transfer = []) => new Promise((done, fail) => {
    if (pending) { fail(new Error('A worker request is already pending')); return; }
    const id = ++serial;
    pending = {id, done, fail};
    worker.postMessage({...payload, id}, transfer);
  });
  return {ask, terminate:() => worker.terminate()};
}

export async function capabilities() {
  const gl = document.createElement('canvas').getContext('webgl2');
  const details = gl?.getExtension('WEBGL_debug_renderer_info');
  let worker;
  let inWorker;
  try {
    worker = workerClient(); inWorker = await worker.ask({operation:'support'});
  } catch (error) { inWorker = {error:error.message}; }
  finally { worker?.terminate(); }
  const hardware = (key) => details ? gl.getParameter(details[key]) : null;
  const report = {userAgent:navigator.userAgent, hardwareConcurrency:navigator.hardwareConcurrency,
    dpr:devicePixelRatio, width:WIDTH, height:HEIGHT, webGL2:Boolean(gl), webglVersion:gl?.getParameter(gl.VERSION),
    vendor:hardware('UNMASKED_VENDOR_WEBGL'), renderer:hardware('UNMASKED_RENDERER_WEBGL'),
    lineWidth:gl && [...gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)],
    maxTextureSize:gl?.getParameter(gl.MAX_TEXTURE_SIZE), offscreen:typeof OffscreenCanvas === 'function',
    transferableCanvas:typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function', inWorker};
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return report;
}

export function verifyCoordinates() {
  const input = parameters(97);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const {gl, phaseLocation} = vertexRenderer(canvas, input);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer);
  const expectedCount = input.length / 3 * 2;
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, expectedCount * 4, gl.STREAM_READ);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
  const output = new Float32Array(expectedCount);
  const phases = [-.2, 0, .125, .47, .9, 1.2];
  const samples = [];
  for (const phase of phases) {
    gl.uniform1f(phaseLocation, phase);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, input.length / 3);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, output);
    const cpu = coordinates(input, phase);
    let cpuMax = 0, independentMax = 0;
    for (let index = 0; index < output.length; index += 2) {
      const [x, baseline, amplitude] = input.subarray(index / 2 * 3, index / 2 * 3 + 3);
      const y = baseline + .0025 * Math.sin(3.5 * x) + amplitude * Math.sin(2 * Math.PI * phase);
      cpuMax = Math.max(cpuMax, Math.abs(cpu[index] - output[index]), Math.abs(cpu[index+1] - output[index+1]));
      independentMax = Math.max(independentMax, Math.abs(x - output[index]), Math.abs(y - output[index+1]));
    }
    samples.push({phase, values:expectedCount, cpuMax, independentMax});
  }
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new Error('GL coordinate readback error: ' + error);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const tolerance = 0.000002;
  if (samples.some(({cpuMax, independentMax}) => !(cpuMax <= tolerance && independentMax <= tolerance))) {
    throw new Error('Vertex coordinate mismatch: ' + JSON.stringify(samples));
  }
  return {tolerance, samples};
}

export async function trial({method, count, frames, seconds}) {
  const canvas = document.querySelector('canvas');
  const {width, height} = canvas;
  const bytes = count * VERTICES * 2 * Float32Array.BYTES_PER_ELEMENT;
  const input = method.startsWith('worker-') ? null : parameters(count);
  let heap = new Float32Array(bytes / 4);
  const records = [];
  let worker, renderer, surface, context, render, readInk, setupBytes = 0, browserTransfer = false;
  let hostToGpuBytesPerDraw = 0, mainWorkerRoundTripBytesPerDraw = 0;
  try {
    if (method === 'worker-coordinates' || method === 'worker-offscreen') {
      worker = workerClient();
      if (method === 'worker-offscreen') {
        const offscreen = canvas.transferControlToOffscreen();
        await worker.ask({operation:'initialize', count, canvas:offscreen}, [offscreen]);
        render = async (phase) => (await worker.ask({operation:'draw',phase})).workerMs;
        readInk = async () => (await worker.ask({operation:'ink'})).ink;
      } else {
        await worker.ask({operation:'initialize',count});
        renderer = vertexRenderer(canvas);
        hostToGpuBytesPerDraw = bytes;
        mainWorkerRoundTripBytesPerDraw = bytes * 2;
        render = async (phase) => {
          const buffer = heap.buffer;
          const reply = worker.ask({operation:'draw',phase,buffer}, [buffer]);
          browserTransfer = buffer.byteLength === 0;
          const {buffer:result,workerMs} = await reply;
          heap = new Float32Array(result);
          renderer.paint(heap);
          return workerMs;
        };
      }
    } else if (method === 'vertex-direct') {
      renderer = vertexRenderer(canvas, input);
      setupBytes = input.byteLength;
      hostToGpuBytesPerDraw = 4;
      render = (phase) => renderer.paint(undefined, phase);
    } else if (method === 'cpu-vertices') {
      renderer = vertexRenderer(canvas);
      hostToGpuBytesPerDraw = bytes;
      render = (phase) => renderer.paint(coordinates(input, phase, heap));
    } else if (method === 'cpu-raster' || method === 'main-canvas') {
      surface = method === 'main-canvas' ? canvas : document.createElement('canvas');
      surface.width = width; surface.height = height;
      context = surface.getContext('2d');
      if (method === 'cpu-raster') {
        renderer = rasterRenderer(canvas);
        hostToGpuBytesPerDraw = width * height * 4;
      }
      render = (phase) => {
        paintCanvas(context, coordinates(input, phase, heap));
        renderer?.paint(surface);
      };
      if (!renderer) readInk = () => inkPixels(context.getImageData(0, 0, width, height).data);
    } else throw new Error('Unknown fixture route: ' + method);
    if (renderer) readInk = () => captureInk(renderer.gl);
    for (let index = 0; index < 6; index++) {
      await new Promise(requestAnimationFrame); await render(index / 12);
    }
    const baseline = performance.now();
    let previous;
    do {
      const raf = await new Promise(requestAnimationFrame);
      const tick = performance.now();
      const phase = records.length / 60 % 1;
      const workerMs = await render(phase);
      records.push({index:records.length, elapsedMs:tick - baseline, rafMs:previous === undefined ? null : raf - previous,
        routeReturnMs:performance.now() - tick, workerMs:workerMs ?? null});
      previous = raf;
    } while (seconds ? performance.now() - baseline < seconds * 1000 : records.length < frames);
    const ink = await readInk();
    if (!ink) throw new Error('No drawn pixels were read back');
    return {method, count, records, ink, hostToGpuBytesPerDraw, mainWorkerRoundTripBytesPerDraw, setupBytes, browserTransfer,
      note:'Byte counts are logical payload sizes. Route return measures JS submission/worker acknowledgement, not GPU completion.'};
  } finally {
    worker?.terminate();
    renderer?.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
