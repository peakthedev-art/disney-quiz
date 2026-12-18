import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { dateDuJour, enMo, pluriel } from '../lib/format';
import {
  LONGUEUR_MAX_NOM,
  MAX_PARTIES,
  TAILLE_MAX_IMPORT,
  effacerParties,
  enregistrerProfil,
  exporter,
  importer,
  toutEffacer,
  useDonnees,
  type BilanImport,
  type ModeImport,
} from '../lib/stockage';
import type { Theme } from '../types';

type Message = { ok: boolean; titre: string; texte: string };

function bilanImport(r: BilanImport): string {
  const phrases = [
    r.mode === 'ajouter'
      ? `${pluriel(r.importees - r.dejaPresentes, 'partie ajoutée', 'parties ajoutées')}, tu en as maintenant ${r.total}.`
      : `${pluriel(r.importees, 'partie importée', 'parties importées')}.`,
  ];
  if (r.dejaPresentes) phrases.push(`${pluriel(r.dejaPresentes, 'partie était', 'parties étaient')} déjà là.`);
  if (r.ignorees) {
    phrases.push(`${pluriel(r.ignorees, 'partie ignorée car invalide ou en double', 'parties ignorées car invalides ou en double')}.`);
  }
  if (r.horsLimite) {
    const anciennes = pluriel(r.horsLimite, "ancienne partie n'a pas été gardée", "anciennes parties n'ont pas été gardées");
    phrases.push(`${anciennes} (${MAX_PARTIES.toLocaleString('fr-FR')} au plus).`);
  }
  if (r.profil.prenom) phrases.push(`Bon retour, ${r.profil.prenom} !`);
  return phrases.join(' ');
}

/** Lit un fichier en suivant la progression (0 à 1). */
function lireFichier(fichier: File, surProgression: (part: number) => void): Promise<string> {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onprogress = (e) => {
      if (e.lengthComputable) surProgression(e.loaded / e.total);
    };
    lecteur.onload = () => resoudre(String(lecteur.result));
    lecteur.onerror = () => rejeter(new Error('Impossible de lire le fichier.'));
    lecteur.readAsText(fichier);
  });
}

export function Profil() {
  const { profil, scores } = useDonnees();
  const [prenom, setPrenom] = useState(profil.prenom);
  const [nom, setNom] = useState(profil.nom);
  const [statutIdentite, setStatutIdentite] = useState('');
  const [statutTheme, setStatutTheme] = useState('');
  const [statutDonnees, setStatutDonnees] = useState('');
  const [mode, setMode] = useState<ModeImport>('ajouter');
  const [progression, setProgression] = useState<{ pourcent: number; etape: string; etat: '' | 'ok' | 'ko' } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  // Données modifiées ailleurs (import, réinitialisation, autre onglet)
  useEffect(() => {
    setPrenom(profil.prenom);
    setNom(profil.nom);
  }, [profil.prenom, profil.nom]);

  const modifie = prenom.trim() !== profil.prenom || nom.trim() !== profil.nom;

  function erreur(e: unknown) {
    return e instanceof Error ? e.message : String(e);
  }

  function enregistrerIdentite(e: FormEvent) {
    e.preventDefault();
    try {
      enregistrerProfil({ prenom, nom });
      setStatutIdentite('Profil enregistré.');
    } catch (err) {
      setStatutIdentite(erreur(err));
    }
  }

  function changerTheme(theme: Theme) {
    try {
      enregistrerProfil({ theme });
      setStatutTheme(theme === 'jour' ? 'Thème jour activé.' : 'Thème nuit activé.');
    } catch (err) {
      setStatutTheme(erreur(err));
    }
  }

  async function telecharger() {
    setStatutDonnees('Signature de l\'export…');
    try {
      const { texte, gardees, exclues } = await exporter();
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
      lien.download = `disney-quiz-${dateDuJour()}.json`;
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
      const horsExport = exclues
        ? ` ${pluriel(exclues, 'partie modifiée ou incohérente n\'a pas été exportée', 'parties modifiées ou incohérentes n\'ont pas été exportées')}.`
        : '';
      setStatutDonnees(`Export téléchargé : ${pluriel(gardees, 'partie')} et ton profil.${horsExport}`);
    } catch (err) {
      setStatutDonnees(`L'export a échoué. ${erreur(err)}`);
    }
  }

  async function choisirFichier(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = ''; // permet de rechoisir le même fichier
    if (!fichier) return;
    setMessage(null);
    setProgression(null);
    setStatutDonnees('');

    if (fichier.size > TAILLE_MAX_IMPORT) {
      setMessage({
        ok: false,
        titre: 'Import impossible',
        texte: `« ${fichier.name} » est trop volumineux (${enMo(fichier.size)}, maximum ${enMo(TAILLE_MAX_IMPORT)}).`,
      });
      return;
    }
    const effet =
      mode === 'ajouter'
        ? 'Ses parties seront ajoutées aux tiennes. Ton profil actuel est conservé.'
        : "Tes parties actuelles seront remplacées par les siennes, ainsi que ton thème. Un prénom vide dans le fichier n'efface pas le tien.";
    if (!confirm(`Importer « ${fichier.name} » ?\n\n${effet}`)) return;

    setProgression({ pourcent: 0, etape: 'Lecture du fichier…', etat: '' });
    try {
      const texte = await lireFichier(fichier, (part) =>
        setProgression({ pourcent: part * 90, etape: 'Lecture du fichier…', etat: '' })
      );
      setProgression({ pourcent: 90, etape: 'Vérification de la signature…', etat: '' });
      const bilan = await importer(texte, mode);
      setProgression({ pourcent: 100, etape: 'Import terminé', etat: 'ok' });
      setMessage({ ok: true, titre: 'Import réussi', texte: bilanImport(bilan) });
    } catch (err) {
      setProgression((p) => ({ pourcent: p?.pourcent ?? 0, etape: 'Import interrompu', etat: 'ko' }));
      setMessage({
        ok: false,
        titre: "L'import a échoué",
        texte: `${erreur(err)} Tes données actuelles n'ont pas été modifiées.`,
      });
    }
  }

  function reinitialiser(cible: 'scores' | 'tout') {
    const question =
      cible === 'tout'
        ? 'Tout effacer ?\n\nTon profil (prénom, nom, thème) et toutes tes parties seront supprimés. Cette action est définitive.'
        : 'Effacer toutes tes parties ?\n\nTon historique et tes statistiques seront supprimés. Ton profil est conservé. Cette action est définitive.';
    if (!confirm(question)) return;
    setMessage(null);
    setProgression(null);
    try {
      if (cible === 'tout') toutEffacer();
      else effacerParties();
      setStatutDonnees(cible === 'tout' ? 'Toutes les données ont été effacées.' : 'Les parties ont été effacées.');
    } catch (err) {
      setStatutDonnees(erreur(err));
    }
  }

  const pourcent = Math.round(progression?.pourcent ?? 0);

  return (
    <>
      <main className="container etroit">
        <h1>{profil.prenom ? `Le profil de ${profil.prenom}` : 'Ton profil'}</h1>
        <p className="chapo">Tes informations et tes réglages. Rien n'est obligatoire.</p>

        <section className="panneau reglage" aria-labelledby="titre-identite">
          <h2 id="titre-identite">Qui es-tu ?</h2>
          <form className="champs" onSubmit={enregistrerIdentite} noValidate>
            <div className="champ">
              <label htmlFor="prenom">
                Prénom <span className="facultatif">facultatif</span>
              </label>
              <input id="prenom" type="text" maxLength={LONGUEUR_MAX_NOM} autoComplete="given-name" value={prenom} onChange={(e) => setPrenom(e.target.value)} />
            </div>
            <div className="champ">
              <label htmlFor="nom">
                Nom <span className="facultatif">facultatif</span>
              </label>
              <input id="nom" type="text" maxLength={LONGUEUR_MAX_NOM} autoComplete="family-name" value={nom} onChange={(e) => setNom(e.target.value)} />
            </div>
            <div className="reglage-actions">
              <button className="btn btn-primaire" type="submit" disabled={!modifie}>
                Enregistrer
              </button>
              <p className="statut" role="status">
                {statutIdentite}
              </p>
            </div>
          </form>
        </section>

        <section className="panneau reglage" aria-labelledby="titre-apparence">
          <h2 id="titre-apparence">Apparence</h2>
          <fieldset className="choix-theme">
            <legend>Thème du site</legend>
            {(['nuit', 'jour'] as Theme[]).map((theme) => (
              <label key={theme} className="option-theme">
                <input type="radio" name="theme" value={theme} checked={profil.theme === theme} onChange={() => changerTheme(theme)} />
                <span className={`apercu apercu-${theme}`} aria-hidden="true" />
                <span>{theme === 'nuit' ? 'Nuit' : 'Jour'}</span>
              </label>
            ))}
          </fieldset>
          <p className="statut" role="status">
            {statutTheme}
          </p>
        </section>

        <section className="panneau reglage" aria-labelledby="titre-donnees">
          <h2 id="titre-donnees">Tes données</h2>
          <p className="note-donnees">
            Ton profil et tes parties sont gardés dans ce navigateur, sans compte ni mot de passe. Pour les garder ou les
            retrouver sur un autre appareil, exporte-les puis importe le fichier là-bas.
          </p>
          <p id="resume-donnees" className="statut">
            {scores.length
              ? `${pluriel(scores.length, 'partie enregistrée', 'parties enregistrées')}.`
              : "Aucune partie enregistrée pour l'instant."}
          </p>

          <div className="ligne-reglage">
            <div>
              <h3>Exporter</h3>
              <p>
                Télécharge ton profil et tes parties dans un fichier JSON signé, pour les garder ou les transférer. Un
                fichier modifié à la main ne pourra plus être importé.
              </p>
            </div>
            <button className="btn btn-fantome" type="button" onClick={telecharger}>
              Télécharger (.json)
            </button>
          </div>

          <div className="ligne-reglage">
            <div>
              <h3>Importer</h3>
              <p>Recharge un fichier exporté ({enMo(TAILLE_MAX_IMPORT)} au plus).</p>
              <fieldset className="mode-import">
                <legend className="visuellement-cache">Que faire de tes parties actuelles ?</legend>
                <label>
                  <input type="radio" name="mode-import" checked={mode === 'ajouter'} onChange={() => setMode('ajouter')} /> Ajouter à mes parties
                </label>
                <label>
                  <input type="radio" name="mode-import" checked={mode === 'remplacer'} onChange={() => setMode('remplacer')} /> Remplacer mes parties
                </label>
              </fieldset>
            </div>
            <label className="btn btn-fantome" htmlFor="fichier-import">
              Choisir un fichier
            </label>
            <input id="fichier-import" className="visuellement-cache" type="file" accept="application/json,.json" onChange={choisirFichier} />

            {progression && (
              <div className={`import-progres${progression.etat ? ` ${progression.etat}` : ''}`}>
                <div className="import-progres-haut">
                  <span>{progression.etape}</span>
                  <span className="import-pourcent">{pourcent} %</span>
                </div>
                <div className="progression" role="progressbar" aria-label="Progression de l'import" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent}>
                  <span style={{ width: `${pourcent}%` }} />
                </div>
              </div>
            )}
            {message && (
              <div className={`message-import ${message.ok ? 'ok' : 'ko'}`} role="alert">
                <p className="message-import-titre">{message.titre}</p>
                <p>{message.texte}</p>
              </div>
            )}
          </div>

          <div className="ligne-reglage">
            <div>
              <h3>Réinitialiser</h3>
              <p>Efface définitivement tes données. Pense à exporter avant si tu veux les garder.</p>
            </div>
            <div className="boutons-danger">
              <button className="btn btn-danger" type="button" onClick={() => reinitialiser('scores')}>
                Effacer les parties
              </button>
              <button className="btn btn-danger" type="button" onClick={() => reinitialiser('tout')}>
                Tout effacer
              </button>
            </div>
          </div>

          <p className="statut" role="status">
            {statutDonnees}
          </p>
        </section>
      </main>

      <footer className="site-footer">
        <p>Ton profil et tes parties sont gardés dans ce navigateur. Pense à les exporter pour les garder.</p>
      </footer>
    </>
  );
}
