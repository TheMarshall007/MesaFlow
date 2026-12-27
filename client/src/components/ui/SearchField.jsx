import FormField from './FormField.jsx';
export default function SearchField({label,...props}){return <FormField>{label}<input type="search" {...props}/></FormField>;}
