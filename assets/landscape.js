// Terrain and relative night-light profiles. Azimuth is clockwise from true north.
const Landscape = (() => {
  const R = 6371000, rad = Math.PI/180, size = 256;
  const cache = new Map();
  const sources = {
    dem:(z,x,y)=>`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
    lamps:(z,x,y)=>`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`
  };

  function destination(lat, lng, bearing, distance) {
    const a = lat*rad, b = bearing*rad, d = distance/R;
    const phi = Math.asin(Math.sin(a)*Math.cos(d) + Math.cos(a)*Math.sin(d)*Math.cos(b));
    const dl = Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(a), Math.cos(d)-Math.sin(a)*Math.sin(phi));
    return [phi/rad,lng + dl/rad];
  }

  function pixel(lat,lng,z) {
    const width = 2**z*size;
    return [(lng+180)/360*width, (1-Math.asinh(Math.tan(lat*rad))/Math.PI)*width/2];
  }

  function decode(kind, data, i) {
    if (!data || data[i+3] < 128) return null;
    if (kind === 'dem') return data[i]*256 + data[i+1] + data[i+2]/256 - 32768;
    // Black Marble is a rendered image, not a calibrated radiance raster.
    return (0.213*data[i]+0.715*data[i+1]+0.072*data[i+2])/255;
  }

  async function tile(url, signal) {
    if (cache.has(url)) return cache.get(url);
    try {
      const res = await fetch(url,{signal});
      if (!res.ok) return null;
      const bitmap = await createImageBitmap(await res.blob(), {colorSpaceConversion:'none'});
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(bitmap,0,0,size,size);
      bitmap.close();
      const data = ctx.getImageData(0,0,size,size).data;
      if (cache.size >= 48) cache.delete(cache.keys().next().value);
      cache.set(url,data);
      return data;
    } catch { return null; }
  }

  // Keep requests bounded at high latitudes by reducing zoom, never invent
  // elevations for a tile that failed. Sample only the required bounding box.
  async function sampler(kind,lat,lng,z,radius,signal) {
    while (z>3 && 2*Math.PI*R*Math.cos(lat*rad)/2**z < radius*1.2) z--;
    const [left,bottom] = pixel(...destination(lat,lng,225,radius*1.45),z);
    const [right,top] = pixel(...destination(lat,lng,45,radius*1.45),z);
    const tiles = new Map(), pending = [];
    for (let x=Math.floor(left/size); x<=Math.floor(right/size); x++) {
      for (let y=Math.floor(top/size); y<=Math.floor(bottom/size); y++) {
        const wrap = (x+2**z)%2**z;
        pending.push(tile(sources[kind](z,wrap,y),signal).then(data=>tiles.set(x+','+y,data)));
      }
    }
    await Promise.all(pending);
    return (lat,lng) => {
      const [x,y] = pixel(lat,lng,z).map(Math.floor);
      const tx = Math.floor(x/size), ty = Math.floor(y/size);
      return decode(kind,tiles.get(tx+','+ty),4*((y-ty*size)*size+x-tx*size));
    };
  }

  function ridge(samples,ground) {
    if (!Number.isFinite(ground)) return null;
    let angle = 0, distance = 0;
    for (const [d,h] of samples) {
      if (!Number.isFinite(h)) return null;
      const elevation = Math.atan2(h-ground-1.6-d*d/(2*R), d)/rad;
      if (elevation > angle) { angle = elevation; distance = d; }
    }
    return {angle,distance};
  }

  function profile(lat,lng,near,far,lamps) {
    const ground = near(lat,lng), origin = lamps(lat,lng);
    const ridges=[], rays=[];
    for (let az=0;az<360;az+=2) {
      const samples = [];
      for (let d=60; d<=20000; d+=d<3000?30:120) {
        const sample = d<3000 ? near : far;
        samples.push([d,sample(...destination(lat,lng,az,d))]);
      }
      ridges.push(ridge(samples,ground));
      let weight=0, brightness=0, valid=true;
      for (let d=500; d<=50000; d+=500) {
        const value = lamps(...destination(lat,lng,az,d));
        if (value === null) { valid=false; break; }
        const w = 1/(1+(d/12000)**2);
        brightness += value*w;
        weight += w;
      }
      rays.push(valid ? brightness/weight : null);
    }
    const lights = rays.map((_,i)=>{
      if (origin===null) return null;
      let total=0, weight=0;
      for(let j=-6;j<=6;j++) {
        const ray = rays[(i+j+180)%180];
        if (ray===null) return null;
        total += ray*(7-Math.abs(j));
        weight += 7-Math.abs(j);
      }
      return Math.min(1,0.35*origin + 0.65*total/weight);
    });
    return {ground,ridges,lights};
  }

  async function load(lat,lng,signal) {
    if (Math.abs(lat)>83) return null;
    const data = await Promise.all([
      sampler('dem',lat,lng,12,3000,signal),
      sampler('dem',lat,lng,10,20000,signal),
      sampler('lamps',lat,lng,8,50000,signal)
    ]);
    if (signal.aborted && signal.reason!=='timeout') return null;
    return profile(lat,lng,...data);
  }
  return {load,profile,destination,pixel,decode,ridge};
})();
if (typeof module === 'object') module.exports = Landscape;
