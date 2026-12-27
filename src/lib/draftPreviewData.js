// Only use with results and lookups already authorized for the current Super Admin.
export function makeDraftPreview(selectedIds, allResults, events, students, teams, published) {
  const selected = new Set(selectedIds);
  if (!selectedIds.length || selected.size !== selectedIds.length) throw new Error('Select distinct draft results.');
  const drafts = allResults.filter(row => selected.has(row.id));
  if (drafts.length !== selected.size || drafts.some(row => row.status !== 'draft')) throw new Error('A selected result is no longer a draft. Close and refresh the list.');
  const byEvent = new Map(events.map(row => [row.id, row]));
  const byStudent = new Map(students.map(row => [row.id, row]));
  const byTeam = new Map(teams.map(row => [row.id, row]));
  if (drafts.some(row => !byEvent.get(row.event_id)?.is_published)) throw new Error('Publish each selected programme before previewing these results.');
  const proposed = drafts.map(row => {
    const event = byEvent.get(row.event_id);
    return { ...row, event_name: event.name, division: event.division, competition_type: event.competition_type, scoring_category: event.scoring_category, item_category: event.item_category, student_name: byStudent.get(row.student_id)?.name || null, team_name: byTeam.get(row.team_id)?.name || null, published_at: null };
  });
  return { drafts, results: [...published, ...proposed] };
}

// Check that the public rows rendered by the preview match the versions read
// afterwards. Otherwise a change between the two requests could be published
// against a version that was never shown to the reviewer.
export function samePublicResult(publicRow, storedRow) {
  if (!storedRow || storedRow.status !== 'published') return false;
  for (const key of ['id', 'event_id', 'student_id', 'team_id', 'placement', 'grade', 'published_at']) {
    if ((publicRow[key] ?? null) !== (storedRow[key] ?? null)) return false;
  }
  return Number(publicRow.points) === Number(storedRow.points);
}
