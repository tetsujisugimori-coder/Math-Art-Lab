export const previewWidth=320;
export const previewHeight=200;

export function paintPreview(context, frame, view) {
  const [x,y,w,h]=view;
  const scale=Math.min(previewWidth/w,previewHeight/h);
  context.resetTransform();
  context.clearRect(0,0,previewWidth,previewHeight);
  context.setTransform(scale,0,0,scale,(previewWidth-scale*w)/2-x*scale,(previewHeight-scale*h)/2-y*scale);
  context.lineJoin=context.lineCap='round';
  if (frame.visible) for (const element of frame.elements) {
    if (!element.points.length) continue;
    const {fill,stroke,width,opacity}=element.style;
    context.beginPath();
    context.moveTo(...element.points[0]);
    for (const point of element.points.slice(1)) context.lineTo(...point);
    if (element.closed) context.closePath();
    context.globalAlpha=opacity;
    if (fill && fill!=='none') { context.fillStyle=fill;context.fill(); }
    if (stroke && stroke!=='none' && width>0) { context.strokeStyle=stroke;context.lineWidth=width;context.stroke(); }
  }
  return context.getImageData(0,0,previewWidth,previewHeight).data;
}

export function rasterDifference(before, after) {
  if (!before || !after || before.length!==after.length) return undefined;
  let maximum=0,channels=0,ink=0;
  for (let i=0;i<before.length;i++) {
    if (i%4===3 && before[i]) ink++;
    const difference=Math.abs(before[i]-after[i]);
    if (difference) channels++;
    maximum=Math.max(maximum,difference);
  }
  return {maximum,channels,ink};
}
