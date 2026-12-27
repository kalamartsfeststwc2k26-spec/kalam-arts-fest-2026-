import { groupPublicResults } from './groupPublicResults.js';
export function initialPreviewOrder(rows) {
  return groupPublicResults(rows).map(g => ({ event_id: g.eventId, result_ids: g.rows.map(r => r.id) }));
}
export function movePreviewEvent(groups, eventId, direction) {
  const index = groups.findIndex(g => g.event_id === eventId);
  const next = index + direction;
  if (index < 0 || ![-1,1].includes(direction) || next < 0 || next >= groups.length) return groups;
  const copy = [...groups]; [copy[index], copy[next]] = [copy[next], copy[index]]; return copy;
}
export function movePreviewItem(groups, eventId, id, direction) {
  return groups.map(group => {
    if (group.event_id !== eventId) return group;
    const index = group.result_ids.indexOf(id), next = index + direction;
    if (index < 0 || ![-1,1].includes(direction) || next < 0 || next >= group.result_ids.length) return group;
    const ids = [...group.result_ids]; [ids[index], ids[next]] = [ids[next], ids[index]];
    return { ...group, result_ids: ids };
  });
}
