// Duplicate labels must remain distinguishable; values remain the original IDs.
export function distinguishResultOptions(items, labelFor) {
  const options = (items || []).map(item => ({ value: item.id, label: String(labelFor(item) || 'Unnamed') }));
  const counts = new Map();
  for (const item of options) {
    const key = item.label.trim().normalize('NFC').toLocaleLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return options.map(item => ({ ...item, label: counts.get(item.label.trim().normalize('NFC').toLocaleLowerCase()) > 1 ? `${item.label} · ID: ${item.value}` : item.label }));
}
