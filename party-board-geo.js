// Star Party — geometria condivisa del tabellone 3D (nessuna dipendenza, evita import circolari).
export const MAP_W=1800,MAP_H=900,UNIT=10;
export const ELEV=54*Math.PI/180,SIN=Math.sin(ELEV),COS=Math.cos(ELEV);
/** Punto del mondo 3D (unità = 10 px) all'altezza h che sullo schermo cade esattamente su (px,py). */
export function at(px,py,h=0){return [(px-MAP_W/2)/UNIT,h,((py-MAP_H/2)/UNIT+h*COS)/SIN]}
/** Punto del terreno (altezza h) sotto le coordinate di mappa (px,py), senza compensazione. */
export function ground(px,py,h=0){return [(px-MAP_W/2)/UNIT,h,(py-MAP_H/2)/UNIT/SIN]}
