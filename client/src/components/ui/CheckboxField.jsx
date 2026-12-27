import './checkbox-field.css';

export default function CheckboxField({label,description,...props}){
  return <label className="checkbox-field"><input type="checkbox" {...props}/><span><strong>{label}</strong>{description&&<small>{description}</small>}</span></label>;
}
