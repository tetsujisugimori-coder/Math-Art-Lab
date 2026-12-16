function segmentDistanceSquared([x,y], [ax,ay], [bx,by]) {
  const dx=bx-ax, dy=by-ay;
  const length=dx*dx+dy*dy;
  const u=length ? Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/length)) : 0;
  return (x-ax-u*dx)**2+(y-ay-u*dy)**2;
}

// The bound refers to the input polyline, whose continuous segments are convex combinations of its vertices.
export function simplifyPolyline(points, tolerance) {
  if (!(tolerance>0) || points.length<4) return points;
  const keep=new Set([0,points.length-1]), ranges=[[0,points.length-1]];
  const limit=tolerance*tolerance;
  while (ranges.length) {
    const [first,last]=ranges.pop();
    let longest=limit,index=-1;
    for (let i=first+1;i<last;i++) {
      const distance=segmentDistanceSquared(points[i],points[first],points[last]);
      if (distance>longest) {longest=distance;index=i;}
    }
    if (index!==-1) {
      keep.add(index);
      ranges.push([first,index],[index,last]);
    }
  }
  return points.filter((_,index)=>keep.has(index));
}
