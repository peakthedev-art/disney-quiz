import { formaterNombre, type Stats } from '../lib/format';

export function Chiffres({ stats }: { stats: Stats }) {
  const vide = stats.parties === 0;
  const note = (v: number) =>
    vide ? '–' : (
      <>
        {formaterNombre(v)}
        <small>/20</small>
      </>
    );

  return (
    <dl className="chiffres">
      <div>
        <dt>Parties jouées</dt>
        <dd>{stats.parties}</dd>
      </div>
      <div>
        <dt>Moyenne</dt>
        <dd>{note(stats.moyenne)}</dd>
      </div>
      <div>
        <dt>Meilleure note</dt>
        <dd>{note(stats.meilleur)}</dd>
      </div>
      <div>
        <dt>Dernière note</dt>
        <dd>{note(stats.dernier)}</dd>
      </div>
      <div>
        <dt>Bonnes réponses</dt>
        <dd>
          {vide ? '–' : (
            <>
              {Math.round(stats.reussite)}
              <small> %</small>
            </>
          )}
        </dd>
      </div>
    </dl>
  );
}
