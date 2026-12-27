export default function DialogHeader({id, eyebrow, title, onClose, closeLabel='Fechar', disabled=false, children}) {
  return <>
    <button type="button" className="dialog-close" aria-label={closeLabel} disabled={disabled} onClick={onClose}>×</button>
    {eyebrow && <p className="eyebrow">{eyebrow}</p>}
    <h2 id={id}>{title}</h2>
    {children}
  </>;
}
