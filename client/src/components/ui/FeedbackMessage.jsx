export default function FeedbackMessage({children,kind="error"}){return <p role={kind==="error"?"alert":"status"} className={kind==="error"?"error-message":"hint"}>{children}</p>;}
