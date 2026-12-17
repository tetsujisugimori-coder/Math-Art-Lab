const vertex = '#version 300 es\nout vec2 uv;\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}';
const fragment = '#version 300 es\nprecision mediump float;\nin vec2 uv;\nuniform sampler2D image;\nout vec4 color;\nvoid main(){color=texture(image,uv);}';

function compositor(canvas) {
  const gl = canvas.getContext('webgl2', {alpha: true, premultipliedAlpha: false});
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  function draw(bitmap) {
    if (gl.isContextLost()) return false;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return gl.getError() === gl.NO_ERROR;
  }
  function read(bitmap,positions) {
    if (!draw(bitmap)) return null;
    const pixel=new Uint8Array(4);
    return positions.map(([x,y]) => {
      gl.readPixels(x,canvas.height-1-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      return gl.getError()===gl.NO_ERROR ? [...pixel] : null;
    });
  }
  return {draw,read};
}

export function createHybrid(stage) {
  const makeLayer = () => {
    const canvas = document.createElement('canvas');
    canvas.className = 'hybrid-layer';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    stage.before(canvas);
    return canvas;
  };
  const canvas = makeLayer();
  const target = makeLayer();
  const context = canvas.getContext('2d');
  const scratch = document.createElement('canvas');
  const group = scratch.getContext('2d');
  let gpu;
  let paths = new WeakMap();
  let last;
  let actual='svg';

  function resize(item, width, height) {
    if (item.width !== width) item.width = width;
    if (item.height !== height) item.height = height;
  }

  function drawPath(layer, path, fill, stroke, width) {
    if (fill && fill !== 'none') { layer.fillStyle = fill; layer.fill(path); }
    if (stroke && stroke !== 'none' && width > 0) {
      layer.strokeStyle = stroke;
      layer.lineWidth = width;
      layer.stroke(path);
    }
  }

  function paint(kind, view, nodes) {
    last = {kind, view, nodes};
    if (kind === 'svg' || !context || typeof Path2D === 'undefined') {
      canvas.hidden = target.hidden = true;
      return actual='svg';
    }
    const canvasStart=measureStart();
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(stage.clientWidth * ratio));
    const height = Math.max(1, Math.round(stage.clientHeight * ratio));
    for (const layer of [canvas, target]) {
      layer.style.width = stage.clientWidth + 'px';
      layer.style.height = stage.clientHeight + 'px';
    }
    resize(canvas, width, height);
    const [x, y, w, h] = view;
    const scale = Math.min(width / w, height / h);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    const offsetX = (width - scale * w) / 2 - scale * x;
    const offsetY = (height - scale * h) / 2 - scale * y;
    context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    context.lineJoin = context.lineCap = 'round';
    for (const node of nodes) {
      const d = node.getAttribute('d');
      let cached = paths.get(node);
      if (cached?.d !== d) { cached = {d, path: new Path2D(d)}; paths.set(node, cached); }
      const opacity = Number(node.getAttribute('opacity') ?? 1);
      if (opacity <= 0 || !d) continue;
      const fill = node.getAttribute('fill');
      const stroke = node.getAttribute('stroke');
      const lineWidth = Number(node.getAttribute('stroke-width'));
      if (opacity < 1 && fill !== 'none' && stroke !== 'none' && lineWidth > 0) {
        if (!group) { canvas.hidden = target.hidden = true; measureEnd('canvas',canvasStart); return actual='svg'; }
        const bounds = node.getBBox();
        const pad = lineWidth * scale / 2 + 2;
        const left = Math.max(0, Math.floor(bounds.x * scale + offsetX - pad));
        const top = Math.max(0, Math.floor(bounds.y * scale + offsetY - pad));
        const right = Math.min(width, Math.ceil((bounds.x + bounds.width) * scale + offsetX + pad));
        const bottom = Math.min(height, Math.ceil((bounds.y + bounds.height) * scale + offsetY + pad));
        if (right <= left || bottom <= top) continue;
        resize(scratch, right - left, bottom - top);
        group.setTransform(1, 0, 0, 1, 0, 0);
        group.clearRect(0, 0, scratch.width, scratch.height);
        group.setTransform(scale, 0, 0, scale, offsetX - left, offsetY - top);
        group.lineJoin = group.lineCap = 'round';
        drawPath(group, cached.path, fill, stroke, lineWidth);
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.globalAlpha = opacity;
        context.drawImage(scratch, left, top);
        context.restore();
      } else {
        context.globalAlpha = opacity;
        drawPath(context, cached.path, fill, stroke, lineWidth);
      }
    }
    measureEnd('canvas',canvasStart);
    let accelerated = false;
    if (kind === 'webgl') {
      const webglStart=measureStart();
      try {
        resize(target, width, height);
        gpu ??= compositor(target);
        accelerated = gpu?.draw(canvas) === true;
      } catch {
        accelerated = false;
      }
      measureEnd('webgl',webglStart);
    }
    target.hidden = !accelerated;
    canvas.hidden = accelerated;
    return actual=accelerated ? 'webgl-svg' : 'canvas-svg';
  }

  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => {
    if (last && last.kind !== 'svg') stage.dataset.renderer = paint(last.kind, last.view, last.nodes);
  }).observe(stage);
  target.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (last) stage.dataset.renderer = paint(last.kind, last.view, last.nodes);
  });
  target.addEventListener('webglcontextrestored', () => {
    gpu = undefined;
    if (last) stage.dataset.renderer = paint(last.kind, last.view, last.nodes);
  });
  return {paint, readSample() {
    if (!last || actual==='svg' || !context) return null;
    const positions=[.25,.5,.75].flatMap((y)=>[.25,.5,.75].map((x)=>[
      Math.floor(canvas.width*x),Math.floor(canvas.height*y),
    ]));
    try {
      const screen=actual==='webgl-svg' ? gpu?.read(canvas,positions) : null;
      const samples=positions.map((xy,index)=>({xy,rgba:[...context.getImageData(...xy,1,1).data],webgl:screen?.[index]??null}));
      return {route:actual,...samples[4],samples};
    } catch { return null; }
  }, reset: () => { paths = new WeakMap(); last = undefined; actual='svg'; }};
}
import {measureStart,measureEnd} from './phase6-timing.js';

