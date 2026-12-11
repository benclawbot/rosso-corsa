// Local settings only; lap / ghost keys stay untouched. Steering changes
// the input curve, not the rules, available lock or physical grip.
const key='rosso-corsa/v1/preferences';
const allowed={track:['toscana','alpi','costa','ardennes'],assists:['easy','sport','sim'],trans:['auto','manual'],graphics:['auto','high','balanced'],steering:['gentle','balanced','quick']};
export const defaults=Object.freeze({track:'toscana',assists:'easy',trans:'auto',graphics:'auto',steering:'balanced',muted:false,cornerAssist:false});
export function validatedPreferences(raw){
 const prefs={...defaults};
 for(const [field,values] of Object.entries(allowed))if(values.includes(raw?.[field]))prefs[field]=raw[field];
 if(typeof raw?.muted==='boolean')prefs.muted=raw.muted;
 if(typeof raw?.cornerAssist==='boolean')prefs.cornerAssist=raw.cornerAssist;
 return prefs;
}
export function loadPreferences(){
 try{return validatedPreferences(JSON.parse(globalThis.localStorage.getItem(key)));}catch{return {...defaults};}
}
export function savePreferences(prefs){
 try{globalThis.localStorage.setItem(key,JSON.stringify(validatedPreferences(prefs)));}catch{}
}

// The old assisted/Sport modes always used corner braking. Keep those laps and ghosts intact.
export function lapStorageKey(track,aids,automatic,cornerAssist){
 const key='rosso-corsa/v1/lap/'+track+'/'+aids+'/'+(automatic?'auto':'manual');
 return aids==='sim'||cornerAssist?key:key+'/direct';
}
