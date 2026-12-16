// Keep timing independent from ghost playback. Old records use [seconds, x, z, heading].
export const maxGhostSamples=3800;
const sessionBests=new Map();

export function clockstr(seconds){
  if(!Number.isFinite(seconds))return '—';
  const ms=Math.round(seconds*1000);
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}

function usableGhost(samples,time){
  if(!Array.isArray(samples)||samples.length<2||samples.length>maxGhostSamples)return false;
  let previous=-1;
  for(const sample of samples){
    if(!Array.isArray(sample)||sample.length!==4||!sample.every(Number.isFinite))return false;
    const [t,x,z,heading]=sample;
    // Recording rounds to hundredths, unlike the stored lap time.
    if(t<0||t<=previous||t>time+.005||Math.max(Math.abs(x),Math.abs(z),Math.abs(heading))>1e6)return false;
    previous=t;
  }
  return true;
}

export function loadLap(key){
  const session=sessionBests.get(key);
  let stored;
  try{stored=JSON.parse(globalThis.localStorage.getItem(key));}catch{}
  if(!Number.isFinite(stored?.time)||stored.time<=0)return session??{time:NaN,record:[]};
  if(session&&session.time<stored.time)return session;
  return {time:stored.time,record:usableGhost(stored.record,stored.time)?stored.record:[]};
}

export function saveLap(key,time,record){
  const lap={time,record};
  try{
    globalThis.localStorage.setItem(key,JSON.stringify(lap));
    sessionBests.delete(key);
    return true;
  }catch{
    // A restart or circuit change shouldn't lose a session-only record.
    sessionBests.set(key,lap);
    return false;
  }
}
