// Illustrative morphology families. The integrated conditions control growth;
// the preset supplies morphology and seed characteristics absent from Γ and u.
(() => {
  const clamp = x => Math.max(0, Math.min(1, x));
  function history(time, sample) {
    let mass = 0, lateral = 0, axial = 0, wet = 0, caps = 0;
    for (let t = 0; t < time; t += .5) {
      const dt = Math.min(.5, time - t);
      const {gamma, u} = sample(t);
      const growth = dt * (.45 + .65 * u) / 100;
      const flat = clamp((1.5 - gamma) / 1.3);
      if (axial > .025) caps += growth * flat;
      mass += growth;
      lateral += growth * flat;
      axial += growth * clamp((gamma - .7) / 2.3);
      wet += growth * u;
    }
    return {mass, lateral, axial, caps, humidity: mass ? wet / mass : 0};
  }

  window.drawForm = (canvas, time, sample, id) => {
    const {width, height} = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {canvas.width = w; canvas.height = h;}
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width/2, height/2);
    const radius = Math.min(width, height) * .445;
    const g = history(time, sample);
    const light = '#ceeaf6', ice = '#a0cbdf', shade = '#729cb5';
    function face(points, color, outline) {
      ctx.beginPath();
      points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
      if (outline) {ctx.strokeStyle=outline; ctx.lineWidth=.014; ctx.stroke();}
    }
    function hex(cx, cy, rx, ry, color, outline) {
      face(Array.from({length:6}, (_, i) => [cx+rx*Math.cos(i*Math.PI/3), cy+ry*Math.sin(i*Math.PI/3)]),color,outline);
    }
    if (time <= 0) {
      ctx.scale(radius,radius);hex(0,0,.045,.045,light);
    } else if (id >= 4 && id <= 10) {
      window.drawPlateShape(ctx,id,radius,g.mass,g.lateral/g.mass,g.humidity);
    } else if (id <= 3) {
      const extent = radius * (.05 + .24*g.mass + .97*g.lateral);
      ctx.scale(extent, extent);
      const core = id === 3 ? .39 : .17;
      for(let arm=0;arm<6;arm++) {
        ctx.save();ctx.rotate(arm*Math.PI/3);
        face([[-.10,-core*.55],[-.046,-.83],[0,-1],[.046,-.83],[.10,-core*.55]],ice,light);
        const count = Math.max(1,Math.floor((id===2?14:id===1?10:6)*g.mass*(.6+g.humidity)));
        for(let i=0;i<count;i++) {
          const y=core + (.89-core)*i/count;
          const reach=(id===3?.18:.34)*(1.12-y)*(.55+g.humidity);
          const breadth=id===2?.020:.039;
          for(const sign of [-1,1]) {
            face([[0,-y+breadth],[sign*reach,-y-reach*.70],[sign*reach*.86,-y-reach*.38],[0,-y-breadth]],light);
            if(id===2) face([[sign*reach*.55,-y-reach*.27],[sign*reach*.68,-y-reach*.65],[sign*reach*.65,-y-reach*.26]],ice);
          }
        }
        ctx.restore();
      }
      hex(0,0,core,core,ice,light);
    } else {
      ctx.scale(radius,radius);ctx.rotate(.29);
      const length=.045+Math.min(.92, g.axial*(id>=14?1.18:1.04));
      const breadth=(id===13?.40:id>=14?.40:.073)*(.12+g.mass);
      function prism(x,y,len,b) {
        face([[x-b,y-len],[x+b,y-len],[x+b,y+len],[x,y+len+b*.28],[x-b,y+len]],ice);
        face([[x-b,y-len],[x-b*.39,y-len+b*.25],[x-b*.39,y+len+b*.17],[x-b,y+len]],shade);
        hex(x,y-len,b,b*.37,light);
      }
      if(id===11 || id===12) {
        for(const [x,tilt,ratio] of (id===11?[[0,0,1]]:[[-1.2,-.08,.82],[1,.09,.91],[0,0,1]])) {
          ctx.save();ctx.rotate(tilt);prism(x*breadth,0,length*ratio,breadth*.75);ctx.restore();
        }
      } else {
        prism(0,0,length,breadth);
        if(id===13) {
          hex(0,-length,breadth*.82,breadth*.27,shade,light);
          hex(0,-length+.012,breadth*.58,breadth*.15,'#527489');
        } else if(g.caps>.001) {
          const cap=breadth+Math.min(.65,g.caps*(id===14?1.45:.73));
          for(const end of [-1,1]) {
            hex(0,end*length,cap,cap*.31,ice,light);
            hex(0,end*length-.017,cap*.92,cap*.27,light);
          }
        }
      }
    }
    ctx.restore();
  };
})();
