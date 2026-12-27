export default function SettingsSection({active,section,onEdit,children}){
  return <div className="settings-content-section" hidden={!active} onChangeCapture={event=>onEdit?.(event.target.closest('[data-dirty-key]')?.dataset.dirtyKey||section)}>{children}</div>;
}

