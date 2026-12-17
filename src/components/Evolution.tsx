import { useState } from 'react';
import { NOMS_JEUX } from '../lib/films';
import { dateCourte, dateLongue, formaterNombre, noteSur20, trierParDate } from '../lib/format';
import type { NumeroJeu, Partie } from '../types';

/* Graphique de l'évolution des notes sur 20 d'un jeu, partie après partie. */

const LARGEUR = 800;
const HAUTEUR = 280;
const MARGE = { haut: 16, droite: 16, bas: 36, gauche: 40 };
const ZONE_L = LARGEUR - MARGE.gauche - MARGE.droite;
const ZONE_H = HAUTEUR - MARGE.haut - MARGE.bas;

const y = (note: number) => MARGE.haut + ZONE_H * (1 - note / 20);

export function Evolution({ scores }: { scores: Partie[] }) {
  const [jeu, setJeu] = useState<NumeroJeu>(1);
  const parties = trierParDate(scores.filter((s) => s.jeu === jeu));
  const notes = parties.map(noteSur20);
  const moyenne = notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : 0;
  const x = (i: number) => MARGE.gauche + (notes.length > 1 ? (ZONE_L * i) / (notes.length - 1) : ZONE_L / 2);
  const trace = notes.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(n).toFixed(1)}`).join(' ');

  return (
    <section className="bloc evolution" aria-labelledby="titre-evolution">
      <div className="evolution-haut">
        <h2 id="titre-evolution">Ton évolution</h2>
        <div className="filtre">
          <label htmlFor="jeu-evolution">Jeu</label>
          <select id="jeu-evolution" value={jeu} onChange={(e) => setJeu(Number(e.target.value) as NumeroJeu)}>
            {([1, 2, 3, 4] as NumeroJeu[]).map((n) => (
              <option key={n} value={n}>
                Jeu {n} : {NOMS_JEUX[n].toLowerCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {parties.length === 0 ? (
        <p className="vide">Aucune partie au jeu {jeu} pour l'instant. Joue une partie pour voir ta courbe apparaître.</p>
      ) : (
        <figure className="graphe">
          <figcaption>
            {parties.length > 1
              ? `Tes ${parties.length} parties, de la plus ancienne à la plus récente. Moyenne : ${formaterNombre(moyenne)}/20.`
              : `Ta première partie : ${formaterNombre(notes[0])}/20. Rejoue pour voir ta progression.`}
          </figcaption>
          <svg
            viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
            role="img"
            aria-label={`Notes du jeu ${jeu} : ${notes.map((n) => formaterNombre(n)).join(', ')} sur 20`}
          >
            {[0, 5, 10, 15, 20].map((n) => (
              <g key={n}>
                <line className="graphe-grille" x1={MARGE.gauche} x2={LARGEUR - MARGE.droite} y1={y(n)} y2={y(n)} />
                <text className="graphe-axe" x={MARGE.gauche - 10} y={y(n) + 4} textAnchor="end">
                  {n}
                </text>
              </g>
            ))}
            {notes.length > 1 && (
              <line className="graphe-moyenne" x1={MARGE.gauche} x2={LARGEUR - MARGE.droite} y1={y(moyenne)} y2={y(moyenne)} />
            )}
            <path className="graphe-ligne" d={trace} />
            {notes.length <= 60 &&
              parties.map((p, i) => (
                <circle key={p.id} className="graphe-point" cx={x(i)} cy={y(notes[i])} r={5}>
                  <title>{`${formaterNombre(notes[i])}/20 le ${dateLongue(p.date)}`}</title>
                </circle>
              ))}
            <text className="graphe-axe" x={MARGE.gauche} y={HAUTEUR - 10}>
              {`Partie 1 · ${dateCourte(parties[0].date)}`}
            </text>
            {parties.length > 1 && (
              <text className="graphe-axe" x={LARGEUR - MARGE.droite} y={HAUTEUR - 10} textAnchor="end">
                {`Partie ${parties.length} · ${dateCourte(parties[parties.length - 1].date)}`}
              </text>
            )}
          </svg>
          {notes.length > 1 && (
            <p className="graphe-legende">
              <span className="legende-ligne" /> Note de chaque partie <span className="legende-moyenne" /> Moyenne
            </p>
          )}
        </figure>
      )}
    </section>
  );
}
