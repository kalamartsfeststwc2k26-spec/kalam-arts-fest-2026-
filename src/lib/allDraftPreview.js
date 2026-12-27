// Only use after database RLS has authorized a Super Admin's draft read.
export function assembleAllDraftPreview(drafts, events, students, teams, published) {
  const byEvent = new Map(events.map(row => [row.id, row]));
  const byStudent = new Map(students.map(row => [row.id, row]));
  const byTeam = new Map(teams.map(row => [row.id, row]));
  if (drafts.some(row => row.status !== 'draft' || !row.id || !byEvent.has(row.event_id))) {
    throw new Error('Draft data changed. Refresh and try again.');
  }
  const privateDrafts = drafts.map(row => {
    const event = byEvent.get(row.event_id);
    return { ...row, event_name: event.name, division: event.division, competition_type: event.competition_type,
      scoring_category: event.scoring_category, item_category: event.item_category,
      student_name: byStudent.get(row.student_id)?.name || null, team_name: byTeam.get(row.team_id)?.name || null,
      event_is_published: Boolean(event.is_published), published_at: null };
  });
  return { drafts: privateDrafts, results: [...published, ...privateDrafts] };
}

// Visibility is deliberately independent from publication selections.
export function visiblePreviewRows(rows, hiddenIds) {
  const hidden = new Set(hiddenIds);
  return rows.filter(row => row.status !== 'draft' || !hidden.has(row.id));
}
