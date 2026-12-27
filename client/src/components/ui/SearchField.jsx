import FormField from './FormField.jsx';
export default function SearchField({label,fieldClassName,...props}){
  return <FormField className={['field',fieldClassName].filter(Boolean).join(' ')}>{label}<input type="search" {...props}/></FormField>;
}
