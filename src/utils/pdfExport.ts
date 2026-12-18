import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CAN_HISTORY,
  CAN_TEAMS,
  CAN_TOP_PLAYERS,
  ENGLISH_LEAGUE_HISTORY,
  ENGLISH_LEAGUE_TEAMS,
} from '../data/historicalData';
import { MatchPredictionResult } from '../types/sports';

export type PdfReportScope = 'complete' | 'predictions' | 'english_league' | 'coupe_dafrique';

export function exportStatsToPdf(
  predictions: MatchPredictionResult[],
  scope: PdfReportScope = 'complete'
) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const compLabelMap: Record<MatchPredictionResult['competition'], string> = {
    english_league: 'English League',
    madagascar_league: 'Madagascar League',
    coupe_du_monde: 'Coupe du Monde',
    coupe_dafrique: "Coupe d'Afrique",
    champions_league: 'Champions League',
  };

  const addHeader = (title: string, subtitle: string) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 297, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Pronostic Pro Score — Bet261 Virtuel Simple', 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text(`${title}  ·  ${subtitle}  ·  Généré le ${nowStr}`, 14, 17);
    doc.setTextColor(15, 23, 42);
  };

  let needsNewPage = false;

  // 1. Tableau des Pronostics
  if (scope === 'complete' || scope === 'predictions') {
    addHeader(
      'Tableau des Prédictions & Cotes',
      `${predictions.length} rencontre(s) analysée(s)`
    );

    autoTable(doc, {
      startY: 27,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [
        [
          'Compétition',
          'Match (Équipe 1 vs Équipe 2)',
          'Cotes (1/X/2)',
          'Total de But (2 choix)',
          'Score Exact (3 choix)',
          'G/NG & Équipes',
          'Gagnant Favori & Cote',
          'Si NUL (X)',
        ],
      ],
      body:
        predictions.length > 0
          ? predictions.map((p) => {
              const t2 = p.totalGoalsBreakdown.slice(0, 2);
              const s2 = p.topExactScores.slice(0, 3);
              const scoreRel =
                p.exactScoreReliability ?? Math.min(98.9, Math.max(85, 84 + p.exactScoreProb));
              const nulText = p.drawScenario
                ? `${p.drawScenario.exactScore} (${p.drawScenario.assuredTotalGoals} buts)\n${p.drawScenario.ggCall} · ${p.drawScenario.reliability.toFixed(1)}%`
                : '-';
              return [
                compLabelMap[p.competition] ?? p.competition,
                `${p.homeTeam}\nvs ${p.awayTeam}`,
                `${p.oddsHome.toFixed(2)} / ${p.oddsDraw.toFixed(2)} / ${p.oddsAway.toFixed(2)}`,
                `#1: ${t2[0]?.goals ?? p.assuredTotalGoals} buts (${t2[0]?.probability ?? ''}%)\n${t2[1] ? `#2: ${t2[1].goals} buts (${t2[1].probability}%)` : ''}`,
                `#1: ${p.exactScore} (${s2[0]?.probability ?? p.exactScoreProb}% · ${scoreRel.toFixed(1)}% sûr)\n${s2[1] ? `#2: ${s2[1].homeGoals}-${s2[1].awayGoals} (${s2[1].probability}%)` : ''}`,
                `${p.ggCall} (${p.ggCall === 'OUI (G/G)' ? p.ggProb : p.ngProb}%)\n${p.homeTeamScoresCall} · ${p.awayTeamScoresCall}`,
                `${p.favoriteOutcome === 'X' ? 'Nul (X)' : `${p.favoriteOutcome} · ${p.favoriteLabel}`}\nCote ${p.favoriteOdds.toFixed(2)} · DC ${p.doubleChanceLabel} (${p.doubleChanceOdds.toFixed(2)})`,
                nulText,
              ];
            })
          : [['-', 'Aucun pronostic enregistré', '-', '-', '-', '-', '-', '-']],
    });

    needsNewPage = true;
  }

  // 2. English League Standings + History
  if (scope === 'complete' || scope === 'english_league') {
    if (needsNewPage) doc.addPage();
    addHeader(
      'English League — Classement Complet & Historique',
      'Noms complets des clubs, xG, GG%, Over 2.5%'
    );

    const sortedEnglish = [...ENGLISH_LEAGUE_TEAMS].sort(
      (a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst)
    );

    autoTable(doc, {
      startY: 27,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 1.8 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [
        [
          '#',
          'Nom Complet du Club',
          'MJ',
          'G',
          'N',
          'P',
          'BP:BC',
          'Diff',
          'Pts',
          'xG/M',
          'xGA/M',
          'GG %',
          'Over 2.5 %',
          'Forme',
        ],
      ],
      body: sortedEnglish.map((t, idx) => [
        idx + 1,
        t.fullName,
        t.played,
        t.wins,
        t.draws,
        t.losses,
        `${t.goalsFor}:${t.goalsAgainst}`,
        t.goalsFor - t.goalsAgainst >= 0
          ? `+${t.goalsFor - t.goalsAgainst}`
          : t.goalsFor - t.goalsAgainst,
        t.points,
        t.xgPerMatch.toFixed(2),
        t.xgaPerMatch.toFixed(2),
        `${t.ggRate}%`,
        `${t.over25Rate}%`,
        t.form.join(' '),
      ]),
    });

    doc.addPage();
    addHeader('English League — Résultats des Matchs Passés', 'Scores FT/HT, xG et buteurs');

    autoTable(doc, {
      startY: 27,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255] },
      head: [['Journée / Date', 'Équipe Domicile', 'Score FT (HT)', 'Équipe Extérieur', 'xG', 'Buteurs']],
      body: ENGLISH_LEAGUE_HISTORY.map((m) => [
        `${m.round} (${m.date})`,
        m.homeTeamFull,
        `${m.homeScoreFT} - ${m.awayScoreFT} (${m.homeScoreHT}-${m.awayScoreHT})`,
        m.awayTeamFull,
        `${m.homeXG.toFixed(2)} - ${m.awayXG.toFixed(2)}`,
        m.scorers.join(', '),
      ]),
    });

    needsNewPage = true;
  }

  // 3. Coupe d'Afrique des Nations (CAN) Standings + Matches + Top Players
  if (scope === 'complete' || scope === 'coupe_dafrique') {
    if (needsNewPage) doc.addPage();
    addHeader(
      "Coupe d'Afrique des Nations — Classement & Performances Joueurs",
      'Statistiques sélections et joueurs'
    );

    const sortedCan = [...CAN_TEAMS].sort(
      (a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst)
    );

    autoTable(doc, {
      startY: 27,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      head: [
        ['#', 'Sélection Nationale', 'Gr.', 'MJ', 'G-N-P', 'BP:BC', 'Pts', 'xG/M', 'GG %', 'Over 2.5 %', 'Forme'],
      ],
      body: sortedCan.map((t, idx) => [
        idx + 1,
        t.fullName,
        t.group || '-',
        t.played,
        `${t.wins}-${t.draws}-${t.losses}`,
        `${t.goalsFor}:${t.goalsAgainst}`,
        t.points,
        t.xgPerMatch.toFixed(2),
        `${t.ggRate}%`,
        `${t.over25Rate}%`,
        t.form.join(' '),
      ]),
    });

    const afterStandingsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;

    autoTable(doc, {
      startY: afterStandingsY + 8,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255] },
      head: [['Joueur', 'Sélection', 'Poste', 'Min', 'Buts', 'Passes D.', 'Tirs Cadrés', 'Passes Clés', 'Note']],
      body: CAN_TOP_PLAYERS.map((pl) => [
        pl.playerName,
        pl.teamName,
        pl.position,
        `${pl.minutes}'`,
        pl.goals,
        pl.assists,
        pl.shotsOnTarget,
        pl.keyPasses,
        pl.rating.toFixed(1),
      ]),
    });

    doc.addPage();
    addHeader("Coupe d'Afrique des Nations — Scores Détaillés des Matchs", 'Résultats historiques et xG');

    autoTable(doc, {
      startY: 27,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      head: [['Phase / Date', 'Sélection 1', 'Score FT (HT)', 'Sélection 2', 'xG', 'Buteurs']],
      body: CAN_HISTORY.map((m) => [
        `${m.round} (${m.date})`,
        m.homeTeamFull,
        `${m.homeScoreFT} - ${m.awayScoreFT} (${m.homeScoreHT}-${m.awayScoreHT})`,
        m.awayTeamFull,
        `${m.homeXG.toFixed(2)} - ${m.awayXG.toFixed(2)}`,
        m.scorers.join(', '),
      ]),
    });
  }

  const filenameMap: Record<PdfReportScope, string> = {
    complete: 'Pronostic_Pro_Score_Bet261_Complet.pdf',
    predictions: 'Pronostic_Pro_Score_Tableau_Predictions.pdf',
    english_league: 'Pronostic_Pro_Score_English_League.pdf',
    coupe_dafrique: 'Pronostic_Pro_Score_Coupe_Afrique.pdf',
  };

  doc.save(filenameMap[scope]);
}
