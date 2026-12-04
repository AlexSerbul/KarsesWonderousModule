const doc=object=>object.document??object;
/** Share native surface and alpha-tested roof geometry between senses and 3D sight. */
export function surfaceCollision(canvas,a,b,type='sight') {
  if(typeof canvas.scene?.testSurfaceCollision==='function'
    && (canvas.scene.testSurfaceCollision(a,b,{type,mode:'any'}) || canvas.scene.testSurfaceCollision(b,a,{type,mode:'any'})))return true;
  if(a.elevation===b.elevation)return false;
  const rect={x:Math.min(a.x,b.x)-1,y:Math.min(a.y,b.y)-1,width:Math.abs(a.x-b.x)+2,height:Math.abs(a.y-b.y)+2};
  const bounds=globalThis.PIXI?.Rectangle?new PIXI.Rectangle(rect.x,rect.y,rect.width,rect.height):rect;
  const tiles=canvas.tiles?.quadtree?.getObjects?.(bounds) ?? canvas.tiles?.placeables ?? canvas.scene?.tiles ?? [];
  for(const tile of tiles) {
    const d=doc(tile), levels=d.flags?.levels??{};
    const blocks=type==='sound' ? d.restrictions?.sound===true
      : d.restrictions?.sight ?? d.restrictions?.light ?? (d.overhead===true || tile.isRoof===true || Number.isFinite(Number(levels.rangeBottom)) && levels.rangeBottom!=='' && levels.rangeBottom!=null && levels.noCollision!==true);
    if(d.hidden || !blocks)continue;
    const z=Number(levels.rangeBottom ?? d.elevation);
    if(!Number.isFinite(z))continue;
    const t=(z-a.elevation)/(b.elevation-a.elevation);
    if(t<0 || t>1)continue;
    const point={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    const mesh=tile.mesh??d.object?.mesh;
    if(typeof mesh?.containsCanvasPoint==='function') {if(mesh.containsCanvasPoint(point))return true;continue;}
    // Legacy tiles without a mesh still have a rotated rectangular footprint.
    // A ready mesh supplies the native texture alpha test, including roof holes.
    const angle=-(d.rotation??0)*Math.PI/180,cx=d.x+d.width/2,cy=d.y+d.height/2;
    const x=(point.x-cx)*Math.cos(angle)-(point.y-cy)*Math.sin(angle),y=(point.x-cx)*Math.sin(angle)+(point.y-cy)*Math.cos(angle);
    if(Math.abs(x)<=d.width/2 && Math.abs(y)<=d.height/2)return true;
  }
  return false;
}
