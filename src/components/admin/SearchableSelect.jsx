import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

// Selection is always an option value, never the typed search text.
export default function SearchableSelect({ label, value, onChange, options, placeholder, required = false, emptyLabel }) {
  const id = useId();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null);
  const [active, setActive] = useState(-1);
  const selected = options.find(option => option.value === value);
  const labelText = selected?.label || '';
  const unavailable = Boolean(value) && !selected;
  const display = query === null ? (unavailable ? 'Selected item unavailable — choose again' : labelText) : query;
  const needle = (query ?? '').trim().normalize('NFC').toLocaleLowerCase();
  const choices = [...(emptyLabel ? [{ value: '', label: emptyLabel }] : []), ...options];
  const matches = choices.filter(option => !needle || option.label.normalize('NFC').toLocaleLowerCase().includes(needle));
  const message = query !== null ? 'Select an option from the list, or press Escape to keep the previous selection.' : unavailable ? 'The selected item is unavailable. Choose an option again.' : required && !value ? 'Choose an option from the list.' : '';

  useEffect(() => { setQuery(null); setActive(-1); }, [value]);
  useLayoutEffect(() => { inputRef.current?.setCustomValidity(message); }, [message]);
  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, id]);

  function choose(option) {
    setQuery(null);
    setActive(-1);
    setOpen(false);
    onChange(option.value);
    inputRef.current?.focus();
  }
  function handleKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); setQuery(null); setActive(-1); setOpen(false); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive(current => event.key === 'ArrowDown' ? Math.min(current + 1, matches.length - 1) : current <= 0 ? matches.length - 1 : current - 1);
    } else if (event.key === 'Enter' && (open || query !== null)) {
      event.preventDefault();
      if (open && active >= 0 && matches[active]) choose(matches[active]);
      else setOpen(true);
    }
  }
  return <div className="min-w-0 text-sm font-semibold text-ink" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); } }}>
    <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
    <div className="relative mt-1.5">
      <input ref={inputRef} id={id} role="combobox" aria-autocomplete="list" aria-describedby={`${id}-hint`} aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open && active >= 0 && matches[active] ? `${id}-option-${active}` : undefined} aria-required={required || undefined} autoComplete="off" type="text" value={display} placeholder={placeholder} onFocus={event => { setOpen(true); event.currentTarget.select(); }} onChange={event => { setQuery(event.target.value); setActive(-1); setOpen(true); }} onKeyDown={handleKey} className="w-full rounded-xl border border-line bg-white py-2.5 pl-3 pr-10 text-sm font-normal text-ink focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy" />
      <button type="button" aria-label={`Show ${label} options`} onMouseDown={event => event.preventDefault()} onClick={() => { setOpen(current => !current); inputRef.current?.focus(); }} className="absolute right-0 top-0 grid h-full w-10 place-items-center rounded-r-xl text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-burgundy"><ChevronDown size={17} aria-hidden="true" /></button>
      {open && <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-raised">
        <ul id={`${id}-list`} role="listbox" aria-label={`${label} options`} className="max-h-56 overflow-y-auto p-1">
          {matches.map((option, index) => <li key={option.value || '__none__'} id={`${id}-option-${index}`} role="option" aria-selected={value === option.value} onMouseDown={event => event.preventDefault()} onClick={() => choose(option)} className={`cursor-pointer break-words rounded-lg px-3 py-2.5 text-sm font-medium ${index === active ? 'bg-page text-navy' : 'text-ink hover:bg-page'}`}>{option.label}</li>)}
        </ul>
        {!matches.length && <p className="px-4 py-3 text-sm font-normal text-muted" role="status">No matching options.</p>}
      </div>}
    </div>
    <p id={`${id}-hint`} className="mt-1 text-xs font-normal text-muted">{query !== null ? 'Select an option; press Escape to keep the previous selection.' : 'Type to search or use the arrow to browse.'}</p>
    {unavailable && query === null && <p className="mt-1 text-xs font-normal text-burgundy">Selected item is unavailable. Choose again before saving.</p>}
  </div>;
}
