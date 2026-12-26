export default function LegacyPortal({route}){
  const legacyUrl=new URL(window.location.href);
  legacyUrl.searchParams.delete('ui');
  legacyUrl.origin=import.meta.env.DEV?'http://127.0.0.1:4173':window.location.origin;

  return <iframe
    className="react-preview-frame"
    title={`MesaFlow atual: ${route.kind}`}
    src={legacyUrl.href}
    allow="camera"
  />;
}
