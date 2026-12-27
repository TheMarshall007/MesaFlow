export default function DialogScrollRegion({label,children}){
  return <div className="dialog-scroll-region" role="region" aria-label={label} tabIndex={0}>{children}</div>;
}
