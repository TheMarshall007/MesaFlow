import './filter-toolbar.css';

export default function FilterToolbar({children,label='Filtros'}){
  return <div className="filter-toolbar" role="group" aria-label={label}>{children}</div>;
}
