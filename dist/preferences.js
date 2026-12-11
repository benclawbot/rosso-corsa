// Local presentation preferences only; lap / ghost keys stay untouched.
const key='rosso-corsa/v1/preferences';
const allowed={track:['toscana','alpi'],assists:['easy','sport','sim'],trans:['auto','manual'],graphics:['auto','high','balanced']};
export const defaults=Object.freeze({track:'toscana',assists:'easy',trans:'auto',graphics:'auto',muted:false});
export function validatedPreferences(raw){
 const prefs={...defaults};
 for(const [field,values] of Object.entries(allowed))if(values.includes(raw?.[field]))prefs[field]=raw[field];
 if(typeof raw?.muted==='boolean')prefs.muted=raw.muted;
 return prefs;
}
export function loadPreferences(){
 try{return validatedPreferences(JSON.parse(globalThis.localStorage.getItem(key)));}catch{return {...defaults};}
}
export function savePreferences(prefs){
 try{globalThis.localStorage.setItem(key,JSON.stringify(validatedPreferences(prefs)));}catch{}
}
