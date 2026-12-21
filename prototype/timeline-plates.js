// Planar and stacked-plate silhouettes for the morphology chooser.
// Coordinates are normalized to the mature radius around the seed.
window.drawPlateShape = function (ctx, form, radius, size, flatHabit, humidityShare) {
  const scale = radius * (.055 + size * (.84 + .24 * flatHabit));
  const ice = '#94bdd5', light = '#c9e6f4', shadow = '#688fab', ridge = '#a9d1e5';
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.scale(scale, scale);

  function face(points, fill, outline) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = .012;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  }
  function hex(r, fill) {
    face(Array.from({length: 6}, (_, i) => [r * Math.cos(i*Math.PI/3), r * Math.sin(i*Math.PI/3)]), fill, light);
  }
  function arms(profile, core, fill) {
    for (let i=0; i<6; i++) {
      ctx.save();
      ctx.rotate(i*Math.PI/3);
      const left = profile.map(([x,y])=>[-x,y]);
      face([...profile, ...left.reverse()], fill, light);
      face([[0,-core*.7], ...profile.slice(1), [0,profile.at(-1)[1]]], ridge);
      ctx.restore();
    }
    hex(core, fill);
  }

  if (form === 9) {
    ctx.rotate(.1);
    hex(.94, ice);
    hex(.89, '#9cc3da');
  } else if (form === 7) {
    ctx.rotate(-.43);
    ctx.scale(1,.54);
    ctx.translate(0,.27);
    hex(.88, shadow);
    ctx.translate(0,-.55);
    hex(.96, ice);
    hex(.88, '#a3c7db');
  } else if (form === 5 || form === 6) {
    const spike = [[.1,-.12],[.15,-.49],[.09,-.78],[0,-1]];
    if (form === 6) {
      ctx.save();ctx.rotate(Math.PI/6);ctx.scale(.93,.93);arms(spike,.19,shadow);ctx.restore();
    }
    arms(spike,.18,ice);
  } else if (form === 4) {
    arms([[.11,-.15],[.19,-.45],[.25,-.65],[.19,-.91],[0,-1]],.25,ice);
  } else if (form === 8) {
    const sector = [[.13,-.24],[.24,-.53],[.26,-.53],[.34,-.81],[.22,-.98],[0,-.98]];
    arms(sector,.48,ice);
    ctx.scale(.9,.9);arms(sector,.47,'rgba(161,201,222,.55)');
  } else if (form === 10) {
    hex(.69,ice);
    for(let i=0;i<6;i++) {
      ctx.rotate(Math.PI/3);
      const reach=.84+.18*humidityShare;
      face([[-.23,-.49],[.17,-.55],[.23,-reach],[-.07,-reach-.06],[-.22,-.72]],ice,light);
      face([[-.07,-reach-.06],[.23,-reach],[.18,-reach+.12],[-.1,-reach+.08]],shadow,light);
    }
  }
  ctx.restore();
};
